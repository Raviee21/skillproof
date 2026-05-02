from flask import Flask, request, jsonify
import zipfile
import os
import io
import re

app = Flask(__name__)

# Extension to Language mapping
EXT_MAP = {
    '.py': 'Python',
    '.js': 'JavaScript',
    '.ts': 'TypeScript',
    '.php': 'PHP',
    '.java': 'Java',
    '.cs': 'C#',
    '.cpp': 'C++', '.cc': 'C++', '.h': 'C++',
    '.go': 'Go',
    '.rb': 'Ruby',
    '.rs': 'Rust',
    '.kt': 'Kotlin',
    '.swift': 'Swift',
    '.dart': 'Dart'
}

# Markup/style extensions (tracked but scored differently)
MARKUP_MAP = {
    '.html': 'HTML', '.htm': 'HTML',
    '.css': 'CSS', '.scss': 'SCSS', '.less': 'CSS'
}

# Config file to Framework mapping
CONFIG_MAP = {
    'package.json': 'Node.js',
    'composer.json': 'PHP/Composer',
    'requirements.txt': 'Python/Pip',
    'Pipfile': 'Python/Pipenv',
    'manage.py': 'Django',
    'pom.xml': 'Maven/Java',
    'build.gradle': 'Gradle/Java',
    'go.mod': 'Go',
    'Gemfile': 'Ruby on Rails',
    'Cargo.toml': 'Rust/Cargo',
    'pubspec.yaml': 'Flutter/Dart'
}

# Framework detection via import/require patterns in code
IMPORT_PATTERNS = {
    'React': [r'from\s+[\'"]react', r'import\s+React', r'require\([\'"]react'],
    'Vue.js': [r'from\s+[\'"]vue', r'import\s+Vue'],
    'Angular': [r'@angular/core', r'@Component'],
    'Express.js': [r'require\([\'"]express', r'from\s+[\'"]express'],
    'Django': [r'from\s+django', r'import\s+django'],
    'Flask': [r'from\s+flask', r'import\s+flask'],
    'Laravel': [r'use\s+Illuminate', r'namespace\s+App'],
    'Spring Boot': [r'org\.springframework', r'@SpringBootApplication'],
    'Next.js': [r'from\s+[\'"]next', r'next/'],
    'FastAPI': [r'from\s+fastapi', r'import\s+fastapi'],
    'TensorFlow': [r'import\s+tensorflow', r'from\s+tensorflow'],
    'PyTorch': [r'import\s+torch', r'from\s+torch'],
    'Tailwind CSS': [r'tailwindcss', r'@tailwind'],
    'Bootstrap': [r'bootstrap'],
    'jQuery': [r'jquery', r'\$\(document\)'],
    'MySQL': [r'mysql', r'mysqli'],
    'PostgreSQL': [r'psycopg2', r'pg_connect'],
    'MongoDB': [r'mongoose', r'pymongo', r'MongoClient'],
    'Redis': [r'redis', r'ioredis'],
    'Docker': [r'Dockerfile'],
    'AWS': [r'boto3', r'aws-sdk'],
    'GraphQL': [r'graphql', r'apollo'],
}

# Design Pattern & Architecture detection
PATTERN_PATTERNS = {
    'Singleton': [r'static\s+.*\s+getInstance', r'instance\s*=\s*None', r'private\s+constructor'],
    'Factory': [r'Factory', r'createProduct', r'Creator'],
    'MVC': [r'Controller', r'Model', r'View'],
    'MVVM': [r'ViewModel', r'LiveData', r'Observable'],
    'Repository': [r'Repository', r'DAO', r'find\(', r'save\('],
    'Observer': [r'subscribe', r'publish', r'addListener', r'EventEmitter'],
    'Middleware': [r'middleware', r'next\(', r'app\.use'],
    'RESTful API': [r'@app\.route', r'router\.', r'fetch\(', r'axios\.', r'HTTP_GET', r'HTTP_POST'],
}

# Comment patterns per language
COMMENT_SINGLE = {
    'Python': '#', 'JavaScript': '//', 'TypeScript': '//', 'PHP': '//',
    'Java': '//', 'C#': '//', 'C++': '//', 'Go': '//', 'Ruby': '#',
    'Rust': '//', 'Kotlin': '//', 'Swift': '//', 'Dart': '//'
}

# Directories that indicate scaffolding/noise (skip these)
NOISE_DIRS = {
    'node_modules', '__pycache__', '.next', '.nuxt', 'vendor', 'dist',
    'build', '.git', '.idea', '.vscode', 'venv', 'env', '.env',
    'target', 'bin', 'obj', '.gradle', 'coverage'
}

# Directories that indicate good project structure
QUALITY_DIRS = {'src', 'lib', 'app', 'core', 'modules', 'components', 'services', 'utils', 'helpers'}
TEST_DIRS = {'test', 'tests', '__tests__', 'spec', 'specs', 'test_', 'testing'}
DOC_FILES = {'readme.md', 'readme.txt', 'readme', 'contributing.md', 'changelog.md', 'docs'}


def is_noise_path(filepath):
    """Check if a file path is inside a noise/scaffolding directory."""
    parts = filepath.replace('\\', '/').lower().split('/')
    return any(part in NOISE_DIRS for part in parts)


def count_code_lines(content, lang):
    """Count actual code lines vs comment lines vs blank lines."""
    lines = content.split('\n')
    code_lines = 0
    comment_lines = 0
    blank_lines = 0
    comment_prefix = COMMENT_SINGLE.get(lang, '//')

    for line in lines:
        stripped = line.strip()
        if not stripped:
            blank_lines += 1
        elif stripped.startswith(comment_prefix):
            comment_lines += 1
        else:
            code_lines += 1

    return code_lines, comment_lines, blank_lines


def detect_frameworks_from_content(content):
    """Detect frameworks by scanning actual import/require statements."""
    detected = set()
    for framework, patterns in IMPORT_PATTERNS.items():
        for pattern in patterns:
            if re.search(pattern, content, re.IGNORECASE):
                detected.add(framework)
                break
    return detected


def detect_patterns_from_content(content):
    """Detect architectural patterns."""
    detected = set()
    for pattern, regexes in PATTERN_PATTERNS.items():
        for regex in regexes:
            if re.search(regex, content, re.IGNORECASE):
                detected.add(pattern)
                break
    return detected


@app.route('/analyze', methods=['POST'])
def analyze():
    if 'file' not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    file = request.files['file']
    if file.filename == '':
        return jsonify({"error": "Empty filename"}), 400

    try:
        z_data = io.BytesIO(file.read())
        with zipfile.ZipFile(z_data, 'r') as z:
            file_list = z.namelist()

            detected_langs = {}
            detected_markup = {}
            config_frameworks = []
            import_frameworks = set()
            detected_patterns = set()
            total_code_lines = 0
            total_comment_lines = 0
            source_file_count = 0
            all_file_count = len(file_list)

            has_readme = False
            has_tests = False
            has_quality_structure = False
            has_license = False
            dir_set = set()

            for name in file_list:
                # Skip noise directories
                if is_noise_path(name):
                    continue

                # Track directories for structure analysis
                parts = name.replace('\\', '/').split('/')
                for part in parts[:-1]:  # skip filename
                    dir_set.add(part.lower())

                basename = os.path.basename(name).lower()
                _, ext = os.path.splitext(name)
                ext = ext.lower()

                # Check for documentation files
                if basename in DOC_FILES or basename.startswith('readme'):
                    has_readme = True
                if basename in ('license', 'license.md', 'license.txt'):
                    has_license = True

                # Check for test directories
                for part in parts:
                    if part.lower() in TEST_DIRS:
                        has_tests = True
                        break

                # Check for quality directory structure
                for part in parts:
                    if part.lower() in QUALITY_DIRS:
                        has_quality_structure = True
                        break

                # Config file framework detection
                if basename in CONFIG_MAP:
                    config_frameworks.append(CONFIG_MAP[basename])

                # Language detection and code analysis
                lang = EXT_MAP.get(ext) or MARKUP_MAP.get(ext)
                if lang:
                    if ext in EXT_MAP:
                        detected_langs[lang] = detected_langs.get(lang, 0) + 1
                    else:
                        detected_markup[lang] = detected_markup.get(lang, 0) + 1

                    source_file_count += 1

                    # Read file content for code quality + framework detection
                    try:
                        with z.open(name) as f:
                            raw = f.read()
                            try:
                                content = raw.decode('utf-8', errors='ignore')
                            except:
                                content = ""

                            if ext in EXT_MAP and content:
                                code, comments, _ = count_code_lines(content, lang)
                                total_code_lines += code
                                total_comment_lines += comments

                                # Scan imports for framework detection
                                detected_fw = detect_frameworks_from_content(content)
                                import_frameworks.update(detected_fw)

                                # Scan for design patterns
                                detected_p = detect_patterns_from_content(content)
                                detected_patterns.update(detected_p)
                    except:
                        pass

            # ─── Merge framework detections ──────────────────────────
            all_frameworks = list(set(config_frameworks) | import_frameworks)

            # ─── Build skills list ───────────────────────────────────
            skills = []
            total_lang_files = sum(detected_langs.values()) or 1

            for lang, count in detected_langs.items():
                confidence = int((count / total_lang_files) * 100)
                if confidence < 10:
                    confidence = 40
                skills.append({
                    "name": lang,
                    "confidence": min(confidence + 20, 95),
                    "type": "language"
                })

            for lang, count in detected_markup.items():
                skills.append({
                    "name": lang,
                    "confidence": min(60, 95),
                    "type": "language"
                })

            for fw in all_frameworks:
                # Import-detected frameworks get higher confidence than config-only
                conf = 90 if fw in import_frameworks else 70
                skills.append({
                    "name": fw,
                    "confidence": conf,
                    "type": "framework"
                })

            for pattern in detected_patterns:
                skills.append({
                    "name": pattern,
                    "type": "pattern"
                })

            # ─── Calculate Code Quality Score (100 pts) ──────────────
            #
            # Code Depth (25 pts) - actual code lines matter
            code_depth_score = 0
            if total_code_lines > 500:
                code_depth_score = 25
            elif total_code_lines > 200:
                code_depth_score = 20
            elif total_code_lines > 50:
                code_depth_score = 15
            elif total_code_lines > 10:
                code_depth_score = 8
            # Bonus: good comment-to-code ratio (10-30% comments is healthy)
            if total_code_lines > 0:
                comment_ratio = total_comment_lines / total_code_lines
                if 0.05 <= comment_ratio <= 0.35:
                    code_depth_score = min(code_depth_score + 3, 25)

            # Structure Quality (25 pts) - proper organization
            structure_score = 0
            if has_quality_structure:
                structure_score += 12
            if len(dir_set) >= 3:
                structure_score += 5  # multi-directory project
            if has_tests:
                structure_score += 8  # test suite present
            structure_score = min(structure_score, 25)

            # Framework Usage (20 pts) - real framework detection
            framework_score = 0
            if len(import_frameworks) >= 2:
                framework_score = 20
            elif len(import_frameworks) >= 1:
                framework_score = 15
            elif len(config_frameworks) >= 1:
                framework_score = 8  # config only, no import proof

            # Complexity Signal (15 pts) - language diversity + scale
            complexity_score = 0
            lang_count = len(detected_langs)
            if lang_count >= 4:
                complexity_score = 15
            elif lang_count >= 3:
                complexity_score = 12
            elif lang_count >= 2:
                complexity_score = 8
            elif lang_count >= 1:
                complexity_score = 5

            # Documentation (15 pts) - README, license, comments
            doc_score = 0
            if has_readme:
                doc_score += 8
            if has_license:
                doc_score += 4
            if total_comment_lines >= 10:
                doc_score += 3
            doc_score = min(doc_score, 15)

            project_score = min(
                code_depth_score + structure_score + framework_score + complexity_score + doc_score,
                100
            )

            return jsonify({
                "success": True,
                "project_score": project_score,
                "file_count": source_file_count,
                "code_lines": total_code_lines,
                "comment_lines": total_comment_lines,
                "has_readme": has_readme,
                "has_tests": has_tests,
                "structure_score": round(structure_score, 2),
                "skills": skills,
                "frameworks_detected": all_frameworks,
                "score_breakdown": {
                    "code_depth": code_depth_score,
                    "structure": structure_score,
                    "framework": framework_score,
                    "complexity": complexity_score,
                    "documentation": doc_score
                },
                "ai_status": "DEEP_ANALYSIS_COMPLETE"
            })

    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    print("SkillProof AI Analysis Service starting on port 5001...")
    app.run(port=5001, debug=True)
