# SkillProof - AI-Powered Hiring Platform

SkillProof is an AI-powered developer verification and hiring platform designed to improve technical hiring by focusing on real skill proof instead of resume claims.

The platform analyzes actual project code, verifies GitHub repositories, and ranks applicants using confidence-weighted scoring based on verified technical skills.

---

### 💡 The Problem & Solution
Traditional hiring relies on inaccurate resume matching. **SkillProof** solves this by:
- **Automated Verification**: AI analysis of uploaded project **ZIP files** to detect code quality, skills, and architectural patterns.
- **GitHub Audits**: Live verification of the connected **GitHub repository** to verify ownership, commit activity, and contribution depth.
- **Weighted Ranking**: Confidence-based scoring (Self-claimed: 0.6 | AI-detected: 0.85 | **Verified: 1.0**).

---

### 🚀 Key Features
**👨‍💻 Applicants**: Apply for jobs, upload projects for AI analysis(Architectural Pattern Detection), link GitHub for verified skills, and follow top companies.
**🧑‍💼 Recruiters**: Post jobs, review applicants, manage company profiles, and easily filter candidates.
**💎 Platform**: Beautiful Glassmorphism design, fast self-contained UI, and secure Role-Based Access.

---

### 🔍 Comparison & Tech
| Feature | SkillProof | Traditional | | Component | Technology |
|---|---|---|---|---|---|
| **Verification** | **AI Analysis** | Keyword match | | **Frontend** | HTML5, Vanilla CSS, JS (No External CDNs) |
| **Audit** | **GitHub Audit** | Manual/None | | **Backend** | PHP 8.x (Procedural) |
| **Trust** | **Verified Proof**| Claims only | | **AI Service** | Python Flask (Pattern Detection) |

---

### 📁 Project Structure
```bash
skillproof/
├── frontend/   # Dashboards & UI Logic
├── php/        # Auth, Jobs, Matching & Verification API
├── ai_service/ # Flask AI Analysis Service
├── database/   # MySQL Schema & Seed Data
└── uploads/    # Secure Project/Avatar Storage
```

---

### ⚙️ Quick Setup

**1. Database Setup**
- Open XAMPP and start **MySQL**.
- Create a new database named `skillproof`.
- Import the `database/schema.sql` file into it.

**2. Start AI Service**
- Open a terminal inside the `ai_service/` folder.
- Install dependencies: `pip install -r requirements.txt`
- Start the server: `python app.py` (Runs on Port 5001).

**3. Run Web Application**
- Start **Apache** in XAMPP.
- Place the project folder inside `xampp/htdocs/`.
- Open your browser and go to `http://localhost/skillproof/frontend/index.html`

---

### 🔒 Security & Roadmap
- **Security**: Prepared Statements, Password Hashing, RBAC, In-memory analysis.
- **Roadmap**: LLM Code Reviews, Dockerization, AWS S3, GitHub OAuth, IDE Extensions.

---

**Developed By: Ravishan Liyanage**

### ⭐ SkillProof: **Proof over claims.**