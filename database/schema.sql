
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255),
  role ENUM('applicant', 'recruiter') NOT NULL DEFAULT 'applicant',
  github_username VARCHAR(255),
  avatar_url VARCHAR(500),
  bio TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);


CREATE TABLE IF NOT EXISTS skills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  category VARCHAR(100) DEFAULT 'general'
);


CREATE TABLE IF NOT EXISTS user_skills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  skill_id INT NOT NULL,
  confidence DECIMAL(5,2) DEFAULT 0.00,
  source ENUM('manual', 'ai_analyzed', 'aggregated') DEFAULT 'manual',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_skill (user_id, skill_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS projects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  project_name VARCHAR(255) NOT NULL,
  github_url VARCHAR(500) NOT NULL,
  description TEXT,
  project_score DECIMAL(5,2) DEFAULT 0.00,
  languages JSON,
  frameworks JSON,
  file_count INT DEFAULT 0,
  code_lines INT DEFAULT 0,
  comment_lines INT DEFAULT 0,
  has_readme BOOLEAN DEFAULT FALSE,
  has_tests BOOLEAN DEFAULT FALSE,
  structure_score DECIMAL(5,2) DEFAULT 0.00,
  analyzed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS project_skills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  skill_id INT NOT NULL,
  confidence DECIMAL(5,2) DEFAULT 0.00,
  UNIQUE KEY unique_project_skill (project_id, skill_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS project_verification (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL UNIQUE,
  verification_score DECIMAL(5,2) DEFAULT 0.00,
  status ENUM('VERIFIED', 'PARTIAL', 'UNVERIFIED', 'PENDING') DEFAULT 'PENDING',
  ownership_score DECIMAL(5,2) DEFAULT 0.00,
  contributor_score DECIMAL(5,2) DEFAULT 0.00,
  commit_ratio DECIMAL(5,2) DEFAULT 0.00,
  commit_recency_score DECIMAL(5,2) DEFAULT 0.00,
  repo_activity_score DECIMAL(5,2) DEFAULT 0.00,
  documentation_score DECIMAL(5,2) DEFAULT 0.00,
  is_fork BOOLEAN DEFAULT FALSE,
  details JSON,
  last_checked TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS jobs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  required_skills JSON,
  skill_level ENUM('beginner', 'intermediate', 'senior', 'expert') DEFAULT 'intermediate',
  location VARCHAR(255),
  job_type ENUM('full-time', 'part-time', 'contract', 'remote', 'hybrid') DEFAULT 'full-time',
  deadline DATE NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  applicant_id INT NOT NULL,
  job_id INT NOT NULL,
  match_score DECIMAL(5,2) DEFAULT 0.00,
  missing_skills JSON,
  feedback TEXT,
  status ENUM('pending', 'reviewed', 'shortlisted', 'rejected') DEFAULT 'pending',
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_application (applicant_id, job_id),
  FOREIGN KEY (applicant_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS experiences (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  title VARCHAR(255),
  company VARCHAR(255),
  location VARCHAR(255),
  start_date DATE,
  end_date DATE,
  description TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


CREATE TABLE IF NOT EXISTS certifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  name VARCHAR(255),
  issuing_organization VARCHAR(255),
  issue_date DATE,
  expiration_date DATE,
  credential_id VARCHAR(255),
  credential_url VARCHAR(255),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);


INSERT IGNORE INTO skills (name, category) VALUES
('JavaScript', 'language'), ('Python', 'language'), ('Java', 'language'),
('TypeScript', 'language'), ('C++', 'language'), ('C#', 'language'),
('Go', 'language'), ('Rust', 'language'), ('PHP', 'language'), ('Ruby', 'language'),
('HTML', 'web'), ('CSS', 'web'), ('SCSS', 'web'),
('React', 'framework'), ('Vue.js', 'framework'), ('Angular', 'framework'),
('Node.js', 'framework'), ('Express.js', 'framework'), ('Django', 'framework'),
('Flask', 'framework'), ('Spring Boot', 'framework'), ('Laravel', 'framework'),
('Next.js', 'framework'), ('Nuxt.js', 'framework'), ('FastAPI', 'framework'),
('MySQL', 'database'), ('PostgreSQL', 'database'), ('MongoDB', 'database'),
('Redis', 'database'), ('SQLite', 'database'),
('Docker', 'devops'), ('Kubernetes', 'devops'), ('AWS', 'cloud'),
('Azure', 'cloud'), ('GCP', 'cloud'), ('Git', 'tool'), ('Linux', 'tool'),
('GraphQL', 'api'), ('REST API', 'api'), ('Machine Learning', 'ai'),
('TensorFlow', 'ai'), ('PyTorch', 'ai'), ('React Native', 'mobile'),
('Flutter', 'mobile'), ('Swift', 'mobile'), ('Kotlin', 'mobile'),
('Tailwind CSS', 'web'), ('Bootstrap', 'web'), ('Webpack', 'tool'),
('Jest', 'testing'), ('Pytest', 'testing');


