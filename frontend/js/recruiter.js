if (redirectIfNotLoggedIn('recruiter')) { /* stop */ }

const currentUser = getUser();
let myJobs = [];
let requiredSkills = [];
let editingJobId = null;

window.addEventListener('DOMContentLoaded', async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const section = urlParams.get('section') || 'overview';
  showSection(section);
  
  if (section === 'applicants' && urlParams.get('job_id')) {
    viewApplicants(urlParams.get('job_id'), urlParams.get('job_name') || 'Applicants');
  }

  if (currentUser) {
    document.getElementById('sidebarName').textContent = currentUser.name;
    document.getElementById('sidebarEmail').textContent = currentUser.email;
    
    const profileNameInput = document.getElementById('profileName');
    const profileBioInput = document.getElementById('profileBio');
    if (profileNameInput) profileNameInput.value = currentUser.name;
    if (profileBioInput) profileBioInput.value = currentUser.bio || '';
  }

  if (currentUser.avatar_url) {
    const imgHtml = `<img src="${fixUrl(currentUser.avatar_url)}" style="width:100%;height:100%;object-fit:cover;" />`;
    document.getElementById('userAvatar').innerHTML = imgHtml;
    const overviewAvatar = document.getElementById('overviewAvatar');
    if(overviewAvatar) overviewAvatar.innerHTML = imgHtml;
  } else {
    document.getElementById('userAvatar').textContent = currentUser.name[0].toUpperCase();
    const overviewAvatar = document.getElementById('overviewAvatar');
    if(overviewAvatar) overviewAvatar.textContent = currentUser.name[0].toUpperCase();
  }
  
  const allKeys = Object.keys(localStorage);
  let localFollowers = 0;
  for(let key of allKeys) {
      if(key.startsWith('sp_followed_companies_')) {
          const list = JSON.parse(localStorage.getItem(key) || '[]');
          if(list.includes(currentUser.id)) localFollowers++;
      }
  }
  const followerDisplay = document.getElementById('followerCountDisplay');
  if(followerDisplay) followerDisplay.textContent = `${localFollowers} Followers`;

  setupSkillChipInput();
  setupPostJobForm();
  await loadMyJobs();
});

function showSection(sectionId) {
  document.querySelectorAll('.inside-page').forEach(section => section.style.display = 'none');
  document.getElementById('section-' + sectionId).style.display = 'block';
  document.querySelectorAll('.menu-btn').forEach(button => button.classList.remove('selected'));
  
  const sectionIndexMap = { overview: 0, post: 1, jobs: 2 };
  const navigationButtons = document.querySelectorAll('.menu-btn');
  if (sectionIndexMap[sectionId] !== undefined && navigationButtons[sectionIndexMap[sectionId]]) {
    navigationButtons[sectionIndexMap[sectionId]].classList.add('selected');
  }

  if (sectionId === 'post' && !editingJobId) {
    resetPostForm();
  }
}

function resetPostForm() {
  editingJobId = null;
  requiredSkills = [];
  const form = document.getElementById('postJobForm');
  if (form) form.reset();
  renderSkillChips();
  
  const header = document.querySelector('#section-post h2');
  const button = document.getElementById('postJobBtn');
  if (header) header.textContent = 'Post a Job';
  if (button) button.innerHTML = '<i data-lucide="rocket"></i> Post Job';
  refreshIcons();
}

function setupSkillChipInput() {
  const input = document.getElementById('skillTagInput');
  if (!input) return;

  const addSkill = () => {
    const inputValue = input.value.trim();
    if (!inputValue) return;
    inputValue.split(',').map(skill => skill.trim()).filter(Boolean).forEach(skill => {
      if (!requiredSkills.includes(skill)) {
        requiredSkills.push(skill);
      }
    });
    renderSkillChips();
    input.value = '';
  };

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); addSkill(); }
  });
  input.addEventListener('blur', addSkill);
  refreshIcons();
}

function renderSkillChips() {
  const chipContainer = document.getElementById('skillChipArea');
  const input = document.getElementById('skillTagInput');
  const existingChips = chipContainer.querySelectorAll('.chip-item');
  existingChips.forEach(chip => chip.remove());

  requiredSkills.forEach((skill, index) => {
    const chip = document.createElement('span');
    chip.className = 'chip-item';
    chip.innerHTML = `${skill} <button onclick="removeSkill(${index})" type="button"><i data-lucide="x" style="width:12px;height:12px;"></i></button>`;
    chipContainer.insertBefore(chip, input);
  });
  refreshIcons();
}

function removeSkill(index) {
  requiredSkills.splice(index, 1);
  renderSkillChips();
}

function setupPostJobForm() {
  const form = document.getElementById('postJobForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const jobData = {
      title: document.getElementById('jobTitle').value.trim(),
      description: document.getElementById('jobDesc').value.trim(),
      skill_level: document.getElementById('jobSkillLevel').value,
      job_type: document.getElementById('jobType').value,
      experience_level: document.getElementById('jobExp').value.trim(),
      location: document.getElementById('jobLocation').value.trim(),
      required_skills: requiredSkills,
      deadline: document.getElementById('jobDeadline').value
    };

    if (!validateForm(jobData, ['title', 'description', 'experience_level'])) return;

    const buttonId = 'postJobBtn';
    setLoading(buttonId, true, editingJobId ? 'Updating...' : 'Posting...');
    try {
      if (editingJobId) {
        await API.updateJob(editingJobId, jobData);
        showToast('✅ Job updated successfully!');
      } else {
        await API.createJob(jobData);
        showToast('✅ Job posted successfully!');
      }

      form.reset();
      editingJobId = null;
      requiredSkills = [];
      renderSkillChips();
      await loadMyJobs();
      showSection('jobs');
    } catch (error) {
      showToast(error.message || 'Failed to process request', 'error');
    } finally {
      setLoading(buttonId, false, editingJobId ? '💾 Update Job' : '🚀 Post Job');
    }
  });
}

async function editJob(jobId) {
  try {
    const response = await API.getJobById(jobId);
    const job = response.job;
    if (!job) return;

    editingJobId = jobId;
    
    document.getElementById('jobTitle').value = job.title;
    document.getElementById('jobDesc').value = job.description;
    document.getElementById('jobSkillLevel').value = job.skill_level;
    document.getElementById('jobType').value = job.job_type;
    document.getElementById('jobExp').value = job.experience_level || '';
    document.getElementById('jobLocation').value = job.location || '';
    document.getElementById('jobDeadline').value = job.deadline || '';
    
    const parseSkills = (s) => {
      if (Array.isArray(s)) return s;
      if (typeof s === 'string') {
        try { return JSON.parse(s); } catch { return []; }
      }
      return [];
    };
    requiredSkills = parseSkills(job.required_skills);
    renderSkillChips();

    const header = document.querySelector('#section-post h2');
    if (header) header.textContent = 'Edit Job Posting';
    
    const button = document.getElementById('postJobBtn');
    button.innerHTML = '<i data-lucide="save"></i> Update Job';

    showSection('post');
    refreshIcons();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (error) {
    showToast(error.message || 'Failed to load job details', 'error');
  }
}

async function loadMyJobs() {
  try {
    const response = await API.getMyJobs();
    myJobs = (response && response.jobs) ? response.jobs : [];

    document.getElementById('statJobs').textContent = myJobs.length;
    const totalApplicantsCount = myJobs.reduce((sum, job) => sum + (job.application_count || 0), 0);
    document.getElementById('statApplicants').textContent = totalApplicantsCount;

    renderJobsList();
    renderOverviewJobs();
    refreshIcons();
  } catch (error) {

  }
}

function renderJobsList() {
  const container = document.getElementById('myJobsList');
  if (myJobs.length === 0) {
    container.innerHTML = `<div class="nothing-here"><div class="nothing-icon"><i data-lucide="briefcase"></i></div><h3>No jobs posted yet</h3><button class="my-button main-btn" style="margin-top:var(--sp-4);" onclick="showSection('post')">Post Your First Job</button></div>`;
    return;
  }
  container.innerHTML = myJobs.map(job => renderJobCard(job)).join('');
}

function renderOverviewJobs() {
  const container = document.getElementById('overviewJobs');
  const recent = myJobs.slice(0, 3);
  if (recent.length === 0) {
    container.innerHTML = `<div class="nothing-here"><div class="nothing-icon"><i data-lucide="briefcase"></i></div><h3>No jobs posted yet</h3><button class="my-button main-btn" style="margin-top:var(--sp-4);" onclick="showSection('post')">Post a Job</button></div>`;
    return;
  }
  container.innerHTML = recent.map(job => renderJobCard(job)).join('');
}

function renderJobCard(job) {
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
  const jobRequiredSkills = parseSkills(job.required_skills);
  const applicantsCount = job.application_count || 0;
  const jobTypeColorMap = { 'full-time': '#10b981', 'remote': '#3b82f6', 'contract': '#f59e0b', 'part-time': '#8b5cf6', 'hybrid': '#ec4899' };
  const jobTypeColor = jobTypeColorMap[job.job_type] || 'var(--text-muted)';

  return `<div class="white-box" style="margin-bottom:var(--sp-4);">
    <div class="spread-out" style="margin-bottom:var(--sp-3);">
      <div>
        <h4>${job.title}</h4>
        <div style="font-size:.82rem;color:${jobTypeColor};margin-top:2px;">● ${job.job_type} · ${job.skill_level}</div>
        ${job.deadline ? `<div style="font-size:.75rem;color:var(--text-muted);margin-top:4px;display:flex;align-items:center;gap:4px;"><i data-lucide="calendar" style="width:12px;height:12px;"></i> Deadline: ${formatDate(job.deadline)}</div>` : ''}
      </div>
      <div style="text-align:right;">
        <div style="font-size:1.6rem;font-weight:800;color:var(--accent-primary);">${applicantsCount}</div>
        <div style="font-size:.72rem;color:var(--text-muted);">Applicants</div>
      </div>
    </div>
    ${jobRequiredSkills.length ? `<div class="tag-list" style="margin-bottom:var(--sp-3);">${jobRequiredSkills.slice(0,5).map(skill => `<span class="tag-item">${skill}</span>`).join('')}${jobRequiredSkills.length > 5 ? `<span class="tag-item">+${jobRequiredSkills.length-5}</span>` : ''}</div>` : ''}
    <div class="spread-out">
      <span style="font-size:.75rem;color:var(--text-muted);">${formatDate(job.created_at)}</span>
      <div style="display:flex;gap:var(--sp-2);">
        <button class="my-button main-btn small-btn" onclick="viewApplicants(${job.id},'${job.title.replace(/'/g,"\\'")}')">View Applicants</button>
        <button class="my-button clear-btn small-btn" style="border:1px solid var(--border-accent);color:var(--accent-primary);" onclick="editJob(${job.id})">Edit</button>
        <button class="my-button red-btn small-btn" onclick="deleteJob(${job.id})">Delete</button>
      </div>
    </div>
  </div>`;
}

async function viewApplicants(jobId, jobTitle) {
  document.getElementById('applicantsJobTitle').textContent = `Applicants - ${jobTitle}`;
  document.getElementById('applicantsList').innerHTML = '<div class="nothing-here"><div class="spinner" style="width:32px;height:32px;border-width:3px;"></div></div>';
  showSection('applicants');

  try {
    const response = await API.getApplicants(jobId);
    const applicants = response.applicants || [];

    if (applicants.length === 0) {
      document.getElementById('applicantsList').innerHTML = `<div class="nothing-here"><div class="nothing-icon"><i data-lucide="user"></i></div><h3>No applicants yet</h3></div>`;
      refreshIcons();
      return;
    }

    document.getElementById('statShortlisted').textContent = applicants.filter(applicant => applicant.status === 'shortlisted').length;

    document.getElementById('applicantsList').innerHTML = applicants.map((applicant, index) => {
      const matchScorePercent = Math.round(applicant.match_score || 0);
      const averageVerificationScore = Math.round(applicant.avg_verification_score || 0);
      const matchScoreColor = getScoreColor(matchScorePercent);
      const rankPosition = index + 1;
      const rankEmoji = rankPosition === 1 ? '<i data-lucide="medal" style="color:var(--accent-yellow);"></i>' : rankPosition === 2 ? '<i data-lucide="medal" style="color:var(--text-secondary);"></i>' : rankPosition === 3 ? '<i data-lucide="medal" style="color:#cd7f32;"></i>' : `#${rankPosition}`;

      const isShortlisted = applicant.status === 'shortlisted';

      return `<div class="white-box ${isShortlisted ? 'shortlisted-highlight' : ''}" style="margin-bottom:var(--sp-4);cursor:pointer;" onclick="openApplicantModal(${JSON.stringify({ ...applicant, job_id: jobId, job_title: jobTitle }).replace(/"/g,'&quot;')})">
        <div style="display:flex;gap:var(--sp-4);align-items:flex-start;">
          <div style="font-size:1.5rem;width:40px;flex-shrink:0;text-align:center;padding-top:4px;">${rankEmoji}</div>
          <div style="flex:1;">
            <div class="spread-out" style="margin-bottom:var(--sp-2);">
              <div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <h4>${applicant.name}</h4>
                  ${isShortlisted ? `<span class="little-tag" style="background:var(--accent-green);color:white;font-size:0.65rem;padding:2px 8px;border:none;"><i data-lucide="check" style="width:10px;height:10px;"></i> SHORTLISTED</span>` : ''}
                </div>
                <div style="font-size:.8rem;color:var(--text-muted);">${applicant.email}${applicant.github_username ? ` · <i data-lucide="git-branch" style="width:12px;height:12px;"></i> @${applicant.github_username}` : ''}</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:1.6rem;font-weight:800;color:${matchScoreColor}">${matchScorePercent}%</div>
                <div style="font-size:.7rem;color:var(--text-muted);">Match</div>
              </div>
            </div>
            <div class="loading-line" style="margin-bottom:var(--sp-3);"><div class="blue-fill" style="width:${matchScorePercent}%;background:${matchScoreColor}"></div></div>
            <div class="spread-out">
              <div style="display:flex;gap:var(--sp-2);align-items:center;flex-wrap:wrap;">
                ${getVerificationBadge(applicant.trust_status || 'PENDING')}
                <span style="font-size:.78rem;color:var(--text-secondary);">Trust: ${averageVerificationScore}%</span>
              </div>
              <div class="tag-list">${(applicant.skills || []).slice(0,3).map(skill => `<span class="tag-item">${skill.name}</span>`).join('')}</div>
            </div>
          </div>
        </div>
      </div>`;
    }).join('');
    refreshIcons();
  } catch (error) {
    showToast(error.message || 'Failed to load applicants', 'error');
  }
}

function openApplicantModal(applicantData) {
  document.getElementById('modalApplicantName').textContent = applicantData.name;
  const matchScorePercent = Math.round(applicantData.match_score || 0);
  const averageVerificationScore = Math.round(applicantData.avg_verification_score || 0);
  const missingSkillsList = applicantData.missing_skills || [];
  const nameInitialCandidate = applicantData.name ? applicantData.name[0].toUpperCase() : '?';

  document.getElementById('modalApplicantContent').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:var(--sp-5);">
      <div style="display:flex;gap:var(--sp-4);align-items:flex-start;">
        <div style="width:64px;height:64px;border-radius:50%;background:linear-gradient(135deg,var(--accent-primary),var(--accent-secondary));display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:800;color:white;flex-shrink:0;overflow:hidden;">
          ${applicantData.avatar_url ? `<img src="${fixUrl(applicantData.avatar_url)}" style="width:64px;height:64px;border-radius:50%;object-fit:cover;" />` : nameInitialCandidate}
        </div>
        <div style="flex:1;">
          <h3 style="margin-bottom:2px;">${applicantData.name}</h3>
          <div style="font-size:.85rem;color:var(--text-muted);margin-bottom:4px;">${applicantData.email}</div>
          ${applicantData.github_username ? `<a href="https://github.com/${applicantData.github_username}" target="_blank" style="font-size:.85rem;display:inline-flex;align-items:center;gap:4px;color:var(--accent-primary);"><i data-lucide="git-branch" style="width:14px;height:14px;"></i> @${applicantData.github_username}</a>` : ''}
          ${applicantData.member_since ? `<div style="font-size:.75rem;color:var(--text-muted);margin-top:4px;"><i data-lucide="calendar" style="width:12px;height:12px;vertical-align:text-bottom;"></i> Member since ${formatDate(applicantData.member_since)}</div>` : ''}
        </div>
        <div style="display:flex;gap:var(--sp-4);text-align:center;">
          <div>
            <div style="font-size:1.8rem;font-weight:800;color:${getScoreColor(matchScorePercent)}">${matchScorePercent}%</div>
            <div style="font-size:.72rem;color:var(--text-muted);">Match</div>
          </div>
          <div>
            <div style="font-size:1.8rem;font-weight:800;color:${getScoreColor(averageVerificationScore)}">${averageVerificationScore}</div>
            <div style="font-size:.72rem;color:var(--text-muted);">Trust Score</div>
          </div>
        </div>
      </div>

      <div style="padding:20px; text-align:center; opacity:0.6; font-size:0.9rem;">
        Quick overview summarized. Use the button below for full developer audit and verified project insights.
      </div>

      <div class="line-break"></div>

      <a href="profile-view.html?user_id=${applicantData.user_id}&from_job=${applicantData.job_id}&job_name=${encodeURIComponent(applicantData.job_title||'')}" class="my-button clear-btn wide-btn" style="display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--border-accent);color:var(--accent-primary);">
        <i data-lucide="user" style="width:16px;height:16px;"></i> View SkillProof Profile
      </a>
      
      <div style="display:flex;gap:var(--sp-3);">
        ${applicantData.status !== 'shortlisted' ? 
          `<button id="shortlistBtn" class="my-button main-btn" style="flex:1;background:var(--accent-green);border-color:var(--accent-green);" onclick="updateStatus(${applicantData.application_id}, 'shortlisted')"><i data-lucide="check-circle" style="width:18px;height:18px;"></i> Shortlist Applicant</button>` :
          `<button id="shortlistBtn" class="my-button clear-btn" style="flex:1;color:var(--accent-red);" onclick="updateStatus(${applicantData.application_id}, 'reviewed')"><i data-lucide="rotate-ccw" style="width:18px;height:18px;"></i> Un-shortlist</button>`
        }
        ${applicantData.status !== 'rejected' ?
          `<button id="rejectBtn" class="my-button red-btn" style="flex:1;" onclick="updateStatus(${applicantData.application_id}, 'rejected')"><i data-lucide="x-circle" style="width:18px;height:18px;"></i> Reject</button>` :
          `<button id="rejectBtn" class="my-button clear-btn" style="flex:1;color:var(--text-muted);" onclick="updateStatus(${applicantData.application_id}, 'reviewed')"><i data-lucide="rotate-ccw" style="width:18px;height:18px;"></i> Undo Reject</button>`
        }
      </div>
    </div>`;

  document.getElementById('applicantModal').classList.add('open');
  refreshIcons();
}

async function updateStatus(applicationId, status) {
  try {
    const loadingBtnId = status === 'shortlisted' ? 'shortlistBtn' : 'rejectBtn';
    setLoading(loadingBtnId, true, 'Updating...');
    await API.updateApplicationStatus(applicationId, status);
    showToast(`Applicant status updated to ${status}`);
    closeModal('applicantModal');
    const activeJob = myJobs.find(job => document.getElementById('applicantsJobTitle').textContent.includes(job.title));
    if (activeJob) {
      await viewApplicants(activeJob.id, document.getElementById('applicantsJobTitle').textContent.replace('Applicants - ', ''));
    }
  } catch (error) {
    showToast(error.message || 'Update failed', 'error');
  } finally {
    setLoading('shortlistBtn', false);
    setLoading('rejectBtn', false);
  }
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

async function deleteJob(jobId) {
  // Confirmation removed as per requirements
  try {
    await API.deleteJob(jobId);
    showToast('Job removed');
    await loadMyJobs();
  } catch (error) {
    showToast(error.message || 'Delete failed', 'error');
  }
}

async function saveProfile() {
  const newName = document.getElementById('profileName').value.trim();
  const newBio = document.getElementById('profileBio').value.trim();
  
  if(!newName) return showToast('Company name is required', 'error');

  setLoading('saveProfileBtn', true, 'Saving...');
  try {
    await API.updateProfile({ name: newName, bio: newBio, github_username: currentUser.github_username });
    currentUser.name = newName;
    currentUser.bio = newBio;
    setUser(currentUser);
    document.getElementById('sidebarName').textContent = newName;
    showToast('Profile updated successfully');
  } catch (error) {
    showToast(error.message || 'Failed to update profile', 'error');
  } finally {
    setLoading('saveProfileBtn', false, 'Save Profile');
  }
}

async function uploadAvatar(event) {
  const file = event.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('avatar', file);

  try {
    showToast('Uploading logo...', 'info');
    const res = await API.uploadAvatar(formData);
    currentUser.avatar_url = res.avatar_url;
    setUser(currentUser);
    
    const imgHtml = `<img src="${fixUrl(res.avatar_url)}" style="width:100%;height:100%;object-fit:cover;" />`;
    document.getElementById('userAvatar').innerHTML = imgHtml;
    document.getElementById('overviewAvatar').innerHTML = imgHtml;
    
    showToast('Logo updated!');
  } catch (error) {
    showToast(error.message || 'Upload failed', 'error');
  }
}

function doLogout() {
  clearAuth();
  window.location.href = 'index.html';
}
