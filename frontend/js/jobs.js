
if (redirectIfNotLoggedIn()) { /* stop */ }

const currentUser = getUser();
let allJobs = [];
let userApplications = [];

window.addEventListener('DOMContentLoaded', async () => {

  try {
    renderSidebar();
    
    if (currentUser) {
      document.getElementById('sidebarName').textContent = currentUser.name;
      document.getElementById('sidebarEmail').textContent = currentUser.email;
      const avatar = document.getElementById('userAvatar');
      if (avatar) {
        if (currentUser.avatar_url) {
          avatar.innerHTML = `<img src="${fixUrl(currentUser.avatar_url)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" />`;
        } else {
          avatar.textContent = currentUser.name[0].toUpperCase();
        }
      }
    }

    if (currentUser && currentUser.role === 'applicant') {
      try {
        const response = await API.getMyApplications();
        userApplications = response.applications || [];
      } catch (error) {

      }
    }

    await loadJobs();

  } catch (error) {

  }
});

window.goToSection = function(sectionId) {

  const dashboardPage = currentUser.role === 'recruiter' ? 'recruiter.html' : 'applicant.html';
  window.location.href = `${dashboardPage}?section=${sectionId}`;
};

window.goToDashboard = function() {
  window.location.href = currentUser.role === 'recruiter' ? 'recruiter.html' : 'applicant.html';
};

function renderSidebar() {
  const nav = document.getElementById('dynamicNav');
  const badge = document.getElementById('roleBadgeContainer');
  if (!nav || !badge) return;
  
  const role = currentUser.role || 'applicant';

  if (role === 'applicant') {
    badge.innerHTML = '<span class="little-tag">Developer</span>';
    nav.innerHTML = `
      <button class="menu-btn" onclick="window.goToSection('profile')"><span class="btn-icon"><i data-lucide="user"></i></span> Profile</button>
      <button class="menu-btn" onclick="window.goToSection('projects')"><span class="btn-icon"><i data-lucide="folder"></i></span> My Projects</button>
      <button class="menu-btn" onclick="window.goToSection('upload')"><span class="btn-icon"><i data-lucide="upload-cloud"></i></span> Upload Project</button>
      <button class="menu-btn" onclick="window.goToSection('skills')"><span class="btn-icon"><i data-lucide="settings"></i></span> Skills</button>
      <button class="menu-btn" onclick="window.goToSection('applications')"><span class="btn-icon"><i data-lucide="file-text"></i></span> Applications</button>
      <button class="menu-btn selected" onclick="location.reload()"><span class="btn-icon"><i data-lucide="briefcase"></i></span> Browse Jobs</button>
    `;
  } else {
    badge.innerHTML = '<span class="little-tag" style="background:rgba(59,130,246,0.15);color:#60a5fa;border-color:rgba(59,130,246,0.3);">Recruiter</span>';
    nav.innerHTML = `
      <button class="menu-btn" onclick="window.goToSection('overview')"><span class="btn-icon"><i data-lucide="bar-chart-3"></i></span> Overview</button>
      <button class="menu-btn" onclick="window.goToSection('post')"><span class="btn-icon"><i data-lucide="plus"></i></span> Post Job</button>
      <button class="menu-btn" onclick="window.goToSection('jobs')"><span class="btn-icon"><i data-lucide="briefcase"></i></span> My Jobs</button>
    `;
  }
  refreshIcons();
}

async function loadJobs() {
  try {
    const response = await API.getJobs();
    allJobs = (response && response.jobs) ? response.jobs : [];
    
    populateSkillFilter();
    
    renderJobs(allJobs);
    refreshIcons();
  } catch (error) {
    showToast(error.message || 'Failed to load jobs', 'error');
  }
}

function populateSkillFilter() {
  const select = document.getElementById('skillFilter');
  if (!select) return;

  const parseSkills = (s) => {
    if (!s) return [];
    if (Array.isArray(s)) return s;
    if (typeof s === 'string') {
      try {
        const p = JSON.parse(s);
        return Array.isArray(p) ? p : [p];
      } catch (e) {
        return s.split(',').map(x => x.trim()).filter(Boolean);
      }
    }
    return [];
  };

  const allSkills = new Set();
  allJobs.forEach(job => {
    const skills = parseSkills(job.required_skills);
    skills.forEach(skill => allSkills.add(skill));
  });

  const sortedSkills = Array.from(allSkills).sort();
  select.innerHTML = '<option value="">All Skills</option>' + 
    sortedSkills.map(skill => `<option value="${skill}">${skill}</option>`).join('');
}

function renderJobs(jobs) {
  const container = document.getElementById('jobsList');
  if (jobs.length === 0) {
    container.innerHTML = `<div class="nothing-here" style="grid-column:1/-1;">
      <div class="nothing-icon"><i data-lucide="search" style="width:48px;height:48px;"></i></div>
      <h3>No jobs found matching your criteria</h3>
      <p style="color:var(--text-muted);margin-top:8px;">Try changing or clearing the filter</p>
    </div>`;
    return;
  }

  container.innerHTML = jobs.map(job => {
    const parseSkills = (s) => {
      if (!s) return [];
      if (Array.isArray(s)) return s;
      if (typeof s === 'string') {
        try {
          const p = JSON.parse(s);
          return Array.isArray(p) ? p : [p];
        } catch (e) {
          return s.split(',').map(x => x.trim()).filter(Boolean);
        }
      }
      return [];
    };
    const skillsList = parseSkills(job.required_skills);
    const hasApplied = userApplications.some(application => parseInt(application.job_id) === parseInt(job.id));
    const isExpired = job.deadline && new Date(job.deadline) < new Date();
    
    let badgeHtml = `<div class="little-tag" style="background:rgba(16,185,129,0.1);color:#10b981;border:1px solid rgba(16,185,129,0.2);">${job.job_type}</div>`;
    if (hasApplied) {
      badgeHtml = `<div class="little-tag" style="background:rgba(59,130,246,0.1);color:#3b82f6;border:1px solid rgba(59,130,246,0.2);"><i data-lucide="check-circle" style="width:12px;height:12px;vertical-align:middle;"></i> Applied</div>`;
    } else if (isExpired) {
      badgeHtml = `<div class="little-tag" style="background:rgba(239,68,68,0.1);color:#ef4444;border:1px solid rgba(239,68,68,0.2);"><i data-lucide="clock" style="width:12px;height:12px;vertical-align:middle;"></i> Expired</div>`;
    }

    const appliedStyle = hasApplied ? 'border-color:rgba(59,130,246,0.25);background:rgba(59,130,246,0.04);' : '';

    return `
      <div class="item-card" style="cursor:pointer;transition:all 0.3s ease;${appliedStyle}" onclick="openJobModal(${job.id})">
        <div class="spread-out" style="margin-bottom:var(--sp-3);">
          <div>
            <h4 style="font-size:1.05rem;margin-bottom:4px;letter-spacing:-0.01em;">${job.title}</h4>
            <div style="font-size:.85rem;color:var(--accent-primary);font-weight:600;cursor:pointer;display:flex;align-items:center;gap:4px;width:max-content;" onclick="event.stopPropagation(); window.location.href='company-view.html?id=${job.company_id}'">
              ${job.company_avatar ? `<img src="${fixUrl(job.company_avatar)}" style="width:16px;height:16px;border-radius:50%;object-fit:cover;" />` : ''}
              ${job.company_name}
            </div>
          </div>
          ${badgeHtml}
        </div>

        <div style="font-size:0.78rem;color:var(--text-muted);display:flex;align-items:center;gap:8px;margin-bottom:var(--sp-3);flex-wrap:wrap;">
          <span style="display:inline-flex;align-items:center;gap:4px;"><i data-lucide="map-pin" style="width:13px;height:13px;"></i> ${job.location || 'Remote'}</span>
          <span style="opacity:0.4;">·</span>
          <span style="display:inline-flex;align-items:center;gap:4px;"><i data-lucide="graduation-cap" style="width:13px;height:13px;"></i> ${job.skill_level}</span>
          <span style="opacity:0.4;">·</span>
          <span style="display:inline-flex;align-items:center;gap:4px;"><i data-lucide="calendar" style="width:13px;height:13px;"></i> ${formatDate(job.created_at)}</span>
        </div>

        <div class="tag-list" style="margin-bottom:var(--sp-4);">
          ${skillsList.slice(0, 4).map(skill => `<span class="tag-item">${skill}</span>`).join('')}
          ${skillsList.length > 4 ? `<span class="tag-item" style="background:none;border:none;color:var(--text-accent);">+${skillsList.length - 4} more</span>` : ''}
        </div>

        <div style="height:1px;background:rgba(255,255,255,0.06);margin-bottom:var(--sp-3);"></div>

        <div class="spread-out">
          <span style="font-size:.78rem;color:var(--text-muted);">Posted by ${job.company_name}</span>
          <button class="my-button main-btn small-btn" style="border-radius:10px;">View Details</button>
        </div>
      </div>
    `;
  }).join('');
}

function filterJobs() {
  const skillQuery = document.getElementById('skillFilter').value.toLowerCase();
  const companyScope = document.getElementById('companyScope').value;
  const jobTypeFilter = document.getElementById('typeFilter').value;
  
  let followedCompanies = [];
  if (companyScope === 'followed' && currentUser) {
      followedCompanies = JSON.parse(localStorage.getItem(`sp_followed_companies_${currentUser.id}`) || '[]');
  }
  
  let filteredJobs = allJobs.filter(job => {
    const parseSkills = (s) => {
      if (!s) return [];
      if (Array.isArray(s)) return s;
      if (typeof s === 'string') {
        try {
          const p = JSON.parse(s);
          return Array.isArray(p) ? p : [p];
        } catch (e) {
          return s.split(',').map(x => x.trim()).filter(Boolean);
        }
      }
      return [];
    };
    const jobSkills = parseSkills(job.required_skills);
    const matchesSkills = skillQuery === "" || jobSkills.some(s => s.toLowerCase() === skillQuery);
    
    const matchesScope = companyScope === 'all' || followedCompanies.includes(parseInt(job.company_id));
    
    const matchesType = !jobTypeFilter || job.job_type === jobTypeFilter;
    
    return matchesSkills && matchesScope && matchesType;
  });
  
  renderJobs(filteredJobs);
  refreshIcons();
}

function openJobModal(jobId) {
  const selectedJob = allJobs.find(job => parseInt(job.id) === parseInt(jobId));
  if (!selectedJob) return;

  const parseSkills = (s) => {
    if (!s) return [];
    if (Array.isArray(s)) return s;
    if (typeof s === 'string') {
      try {
        const p = JSON.parse(s);
        return Array.isArray(p) ? p : [p];
      } catch (e) {
        return s.split(',').map(x => x.trim()).filter(Boolean);
      }
    }
    return [];
  };
  const requiredSkillsList = parseSkills(selectedJob.required_skills);

  const isApplicantRole = currentUser.role === 'applicant';
  const hasAppliedForJob = userApplications.some(application => parseInt(application.job_id) === parseInt(selectedJob.id));
  const isJobExpired = selectedJob.deadline && new Date(selectedJob.deadline) < new Date();

  document.getElementById('modalJobContent').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:var(--sp-5);">
      <div class="spread-out">
        <div style="display:flex;align-items:center;gap:14px;">
          <div style="width:46px;height:46px;border-radius:12px;background:var(--grad-primary);display:flex;align-items:center;justify-content:center;box-shadow:0 0 16px rgba(108,99,255,0.25);flex-shrink:0;">
            <i data-lucide="briefcase" style="width:22px;height:22px;color:white;"></i>
          </div>
          <div>
            <h2 style="margin-bottom:2px;font-size:1.3rem;font-weight:800;">${selectedJob.title}</h2>
            <div style="color:var(--accent-primary);font-weight:600;font-size:.95rem;cursor:pointer;display:flex;align-items:center;gap:6px;width:max-content;" onclick="window.location.href='company-view.html?id=${selectedJob.company_id}'">
              ${selectedJob.company_avatar ? `<img src="${fixUrl(selectedJob.company_avatar)}" style="width:18px;height:18px;border-radius:50%;object-fit:cover;" />` : ''}
              ${selectedJob.company_name}
            </div>
          </div>
        </div>
        <div class="little-tag" style="font-size:.85rem;padding:6px 16px;background:rgba(16,185,129,0.08);color:#10b981;border:1px solid rgba(16,185,129,0.2);">${selectedJob.job_type}</div>
      </div>

      <div class="two-columns">
        <div style="padding:var(--sp-4);display:flex;align-items:center;gap:12px;background:rgba(0,0,0,0.2);border-radius:16px;border:1px solid rgba(255,255,255,0.04);">
          <i data-lucide="map-pin" style="color:var(--accent-primary);width:20px;height:20px;flex-shrink:0;"></i>
          <div>
            <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;letter-spacing:0.05em;">Location</div>
            <div style="font-weight:600;font-size:.95rem;">${selectedJob.location || 'Remote'}</div>
          </div>
        </div>
        <div style="padding:var(--sp-4);display:flex;align-items:center;gap:12px;background:rgba(0,0,0,0.2);border-radius:16px;border:1px solid rgba(255,255,255,0.04);">
          <i data-lucide="graduation-cap" style="color:var(--accent-primary);width:20px;height:20px;flex-shrink:0;"></i>
          <div>
            <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700;letter-spacing:0.05em;">Skill Level</div>
            <div style="font-weight:600;text-transform:capitalize;font-size:.95rem;">${selectedJob.skill_level}</div>
          </div>
        </div>
      </div>

      <div>
        <div class="title-text">Required Skills</div>
        <div class="tag-list">
          ${requiredSkillsList.map(skill => `<span class="tag-item">${skill}</span>`).join('') || '<span style="color:var(--text-muted);">None specified</span>'}
        </div>
      </div>

      <div style="background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:16px;padding:var(--sp-5);">
        <div class="title-text" style="margin-bottom:var(--sp-3);">Job Description</div>
        <div style="color:var(--text-secondary);white-space:pre-wrap;line-height:1.7;font-size:.9rem;">${selectedJob.description}</div>
      </div>

      <div style="height:1px;background:rgba(255,255,255,0.06);"></div>

      <div class="spread-out" style="flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-size:.82rem;color:var(--text-muted);display:flex;align-items:center;gap:6px;"><i data-lucide="calendar" style="width:14px;height:14px;"></i> Published: ${formatDate(selectedJob.created_at)}</div>
          ${selectedJob.deadline ? `<div style="font-size:.82rem;color:${isJobExpired ? 'var(--accent-red)' : 'var(--accent-green)'};font-weight:600;margin-top:4px;display:flex;align-items:center;gap:6px;"><i data-lucide="clock" style="width:14px;height:14px;"></i> Deadline: ${formatDate(selectedJob.deadline)} ${isJobExpired ? '(Passed)' : ''}</div>` : ''}
        </div>
        ${isApplicantRole ? 
          (hasAppliedForJob ? 
            `<button class="my-button gray-btn big-btn" disabled style="border-radius:14px;"><i data-lucide="check-circle" style="width:18px;height:18px;"></i> Already Applied</button>` :
            (isJobExpired ? 
              `<button class="my-button red-btn big-btn" disabled style="border-radius:14px;"><i data-lucide="clock" style="width:18px;height:18px;"></i> Deadline Passed</button>` :
              `<button id="applyBtn" class="my-button main-btn big-btn" onclick="applyToJob(${selectedJob.id})" style="border-radius:14px;">Apply with SkillProof</button>`
            )
          ) :
          `<span style="color:var(--text-muted);font-size:.85rem;">Login as Applicant to apply</span>`
        }
      </div>
    </div>
  `;

  document.getElementById('jobModal').classList.add('open');
  refreshIcons();
}

async function applyToJob(jobId) {
  setLoading('applyBtn', true, 'Analyzing match...');
  try {
    const response = await API.applyToJob(jobId);
    showToast('✅ Application submitted! Check your Applications tab for AI feedback.');
    if (currentUser.role === 'applicant') {
      const applicationResponse = await API.getMyApplications();
      userApplications = applicationResponse.applications || [];
    }
    renderJobs(allJobs);
    closeModal('jobModal');
  } catch (error) {
    showToast(error.message || 'Application failed', 'error');
  } finally {
    setLoading('applyBtn', false, 'Apply with SkillProof');
  }
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.remove('open');
}

function doLogout() {
  clearAuth();
  window.location.href = 'index.html';
}
