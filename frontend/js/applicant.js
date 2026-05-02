if (redirectIfNotLoggedIn('applicant')) { /* stop */ }

let currentUser = getUser();
let allProjects = [];
let pendingSkills = [];
let currentProfileData = null;

window.addEventListener('DOMContentLoaded', async () => {
  const urlParams = new URLSearchParams(window.location.search);
  const section = urlParams.get('section') || 'profile';
  showSection(section);

  document.getElementById('sidebarName').textContent = currentUser.name;
  document.getElementById('sidebarEmail').textContent = currentUser.email;
  if (currentUser.avatar_url) {
    document.getElementById('userAvatarSmall').innerHTML = `<img src="${fixUrl(currentUser.avatar_url)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" />`;
  } else {
    document.getElementById('userAvatarSmall').textContent = currentUser.name[0].toUpperCase();
  }

  try {
    const response = await API.getProfile();
    currentUser = { ...currentUser, ...response.user };
    if (document.getElementById('githubInput')) {
      document.getElementById('githubInput').value = currentUser.github_username || '';
      document.getElementById('bioInput').value = currentUser.bio || '';
    }
    renderAllSkills(response.user.skills || []);
  } catch (error) {

  }

  await loadProjects();
  setupFileDropZone();
  setupUploadForm();
  await loadApplications();
});

function showSection(sectionId) {
  document.querySelectorAll('.inside-page').forEach(section => section.style.display = 'none');
  document.getElementById('section-' + sectionId).style.display = 'block';
  document.querySelectorAll('.menu-btn').forEach(button => button.classList.remove('selected'));
  const sectionIndexMap = { profile:0, projects:1, upload:2, skills:3, applications:4 };
  const targetNavItem = document.querySelectorAll('.menu-btn')[sectionIndexMap[sectionId]];
  if (targetNavItem) targetNavItem.classList.add('selected');
}

async function loadProjects() {
  try {
    const response = await API.getProjects();
    allProjects = (response && response.projects) ? response.projects : [];
    await renderProfile();
    renderProjectList();
    refreshIcons();
  } catch (error) {

  }
}

async function renderProfile() {
  const container = document.getElementById('profileSection');
  if (!container) return;

  try {
    const response = await API.getProfile();
    const userData = response.user;
    currentUser = { ...currentUser, ...userData };
    currentProfileData = userData;

    const nameInitial = userData.name ? userData.name[0].toUpperCase() : '?';
    const getSkillConfidenceColor = (confidence) => confidence >= 75 ? '#10b981' : confidence >= 50 ? '#f59e0b' : '#ef4444';

    container.innerHTML = `
      <div class="top-header">
        <div style="display:flex; align-items:center; gap:20px; width:100%;">
          <div class="big-pic-box" onclick="document.getElementById('avatarInput').click()">
            ${userData.avatar_url ? `<img src="${fixUrl(userData.avatar_url)}" />` : nameInitial}
            <div class="pic-hover"><i data-lucide="camera" style="width:24px;height:24px;"></i></div>
            <input type="file" id="avatarInput" style="display:none;" accept="image/*" onchange="window.uploadAvatar(this)" />
          </div>
          <div style="flex:1;">
            <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
              <h2 style="font-size:1.8rem; font-weight:900; margin:0;">${userData.name}</h2>
              ${userData.github_username ? `
                <a href="https://github.com/${userData.github_username}" target="_blank" style="color:var(--accent-blue); text-decoration:none; display:inline-flex; align-items:center; gap:4px; font-size:0.9rem; margin-top:4px; font-weight:600; transition:all 0.2s;" onmouseover="this.style.textDecoration='underline'" onmouseout="this.style.textDecoration='none'">
                  <i data-lucide="github" style="width:16px; height:16px;"></i> @${userData.github_username}
                </a>
              ` : ''}
            </div>
            <div id="profileBio" class="bio-box" contenteditable="true" onblur="window.saveProfileBio(this.innerText)" data-placeholder="Tell recruiters about yourself">${userData.bio || ''}</div>
            ${(() => {
              const pc = userData.profile_completeness || 0;
              if (pc >= 100) return '';
              const pcColor = pc >= 80 ? '#10b981' : pc >= 50 ? '#f59e0b' : '#ef4444';
              const hints = [];
              if (!userData.avatar_url) hints.push('avatar');
              if (!userData.bio) hints.push('bio');
              if (!userData.github_username) hints.push('GitHub username');
              if (!userData.projects || userData.projects.length === 0) hints.push('a project');
              if (!userData.skills || userData.skills.length < 3) hints.push('3+ skills');
              if (!userData.experiences || userData.experiences.length === 0) hints.push('experience');
              if (!userData.certifications || userData.certifications.length === 0) hints.push('a certification');
              const hintText = `Add ${hints.slice(0, 2).join(' & ')} to boost your profile`;
              return `
                <div style="margin-top:10px;max-width:350px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                    <span style="font-size:.72rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;">Profile Completeness</span>
                    <span style="font-size:.82rem;font-weight:800;color:${pcColor};">${pc}%</span>
                  </div>
                  <div style="width:100%;height:6px;background:rgba(255,255,255,0.06);border-radius:999px;overflow:hidden;">
                    <div style="width:${pc}%;height:100%;background:${pcColor};border-radius:999px;transition:width 0.4s ease;"></div>
                  </div>
                  <div style="font-size:.7rem;color:var(--text-muted);margin-top:4px;">${hintText}</div>
                </div>`;
            })()}
          </div>
        </div>
      </div>

      <div class="middle-boxes">
        <div class="item-card">
          <div class="card-head"><i data-lucide="layers"></i> Verified Expertise</div>
          <div style="max-height: 250px; overflow-y: auto; padding-right: 5px;">
            ${userData.skills.length ? userData.skills
              .sort((a, b) => (b.source === 'ai_analyzed') - (a.source === 'ai_analyzed'))
              .map(skill => {
              const isVerified = skill.source === 'ai_analyzed';
              return `
                <div class="list-item-row" style="margin-bottom:12px; align-items:center;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-weight:600; font-size:0.9rem;">${skill.name}</span>
                    ${isVerified ? '<i data-lucide="check-circle" style="width:14px; height:14px; color:#10b981;"></i>' : ''}
                  </div>
                </div>
              `;
            }).join('') : '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:20px 0;">Add projects to detect your skills</p>'}
          </div>
        </div>

        <div class="item-card">
          <div class="card-head" style="justify-content: space-between;">
            <div style="display:flex;align-items:center;gap:8px;"><i data-lucide="briefcase"></i> Experiences</div>
            <button class="my-button clear-btn small-btn" onclick="openModal('experienceModal')" style="padding: 2px 6px;"><i data-lucide="plus" style="width:14px;"></i></button>
          </div>
          <div style="max-height: 250px; overflow-y: auto; padding-right: 5px;">
             ${userData.experiences && userData.experiences.length ? userData.experiences.slice(0, 3).map(exp => `
                <div style="margin-bottom:16px; border-left:2px solid var(--accent-primary); padding-left:12px; position:relative;">
                  <div style="font-weight:700; font-size:0.9rem; color:var(--text-primary);">${exp.title}</div>
                  <div style="font-size:0.8rem; color:var(--accent-primary); opacity:0.9;">${exp.company}</div>
                  <div style="font-size:0.7rem; color:var(--text-muted); margin-top:2px;">
                    ${formatMonthYear(exp.start_date) || 'Unknown'} - 
                    ${formatMonthYear(exp.end_date) || 'Present'}
                  </div>
                  ${exp.description ? `<div style="font-size:0.75rem; color:var(--text-secondary); margin-top:4px; line-height:1.4;">${exp.description}</div>` : ''}
                </div>
             `).join('') : '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:20px 0;">No experiences added yet.</p>'}
             ${userData.experiences && userData.experiences.length > 3 ? `
                <button class="my-button clear-btn small-btn wide-btn" style="margin-top:8px;font-size:0.75rem;color:var(--accent-primary);" onclick="window.viewAllExperiences()">View all ${userData.experiences.length} experiences</button>
             ` : ''}
          </div>
        </div>

        <div class="item-card">
          <div class="card-head" style="justify-content: space-between;">
            <div style="display:flex;align-items:center;gap:8px;"><i data-lucide="award"></i> Certifications</div>
            <button class="my-button clear-btn small-btn" onclick="openModal('certificationModal')" style="padding: 2px 6px;"><i data-lucide="plus" style="width:14px;"></i></button>
          </div>
          <div style="max-height: 250px; overflow-y: auto; padding-right: 5px;">
             ${userData.certifications && userData.certifications.length ? userData.certifications.slice(0, 3).map(cert => `
                <div style="margin-bottom:16px; border-left:2px solid var(--accent-green); padding-left:12px;">
                  <div style="font-weight:700; font-size:0.9rem; color:var(--text-primary);">${cert.name}</div>
                  <div style="font-size:0.8rem; color:var(--accent-green); opacity:0.9;">${cert.issuing_organization}</div>
                  <div style="font-size:0.7rem; color:var(--text-muted); margin-top:2px;">
                    Issued: ${formatMonthYear(cert.issue_date) || 'Unknown'}
                  </div>
                  ${cert.credential_id ? `<div style="font-size:0.65rem; color:var(--text-muted); font-family:monospace; margin-top:2px;">ID: ${cert.credential_id}</div>` : ''}
                  ${cert.credential_url ? `
                    <a href="${cert.credential_url}" target="_blank" class="my-button clear-btn small-btn" style="margin-top:8px; padding: 3px 8px; display:inline-flex; align-items:center; gap:5px; color:var(--accent-green); border:1px solid rgba(16,185,129,0.15); font-size:0.65rem;">
                      View Credentials <i data-lucide="external-link" style="width:12px; height:12px;"></i>
                    </a>
                  ` : ''}
                </div>
             `).join('') : '<p style="color:var(--text-muted);font-size:0.8rem;text-align:center;padding:20px 0;">No certifications added yet.</p>'}
             ${userData.certifications && userData.certifications.length > 3 ? `
                <button class="my-button clear-btn small-btn wide-btn" style="margin-top:8px;font-size:0.75rem;color:var(--accent-green);" onclick="window.viewAllCertifications()">View all ${userData.certifications.length} certifications</button>
             ` : ''}
          </div>
        </div>
      </div>

      <div class="bottom-part">
        <div class="card-head"><i data-lucide="box"></i> Portfolio Highlights</div>
        <div class="projects-area">
          ${allProjects.length ? allProjects.slice(0, 4).map(p => `
            <div class="list-item">
              <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                <div>
                  <h4 style="letter-spacing:-0.01em; margin:0;">${p.project_name}</h4>
                  <div style="font-size:0.8rem; color:var(--text-muted); margin-top:4px; display:flex; align-items:center; gap:5px;">
                    <i data-lucide="github" style="width:12px;"></i> ${p.github_url.split('/').pop()}
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:15px;">
                  <div style="display:flex; flex-direction:column; align-items:center;">
                     <div class="rank-tag" style="width:40px;height:40px;border-color:${getScoreColor(p.project_score)}; color:${getScoreColor(p.project_score)}; font-size:1rem;">${Math.round(p.project_score)}</div>
                     <span style="font-size:0.6rem; color:var(--text-muted); margin-top:2px;">SCORE</span>
                  </div>
                  <div class="little-tag" style="background:rgba(16, 185, 129, 0.06); border-color:rgba(16, 185, 129, 0.15);">
                    <i data-lucide="verified" style="width:14px;color:#10b981;"></i>
                    ${p.verification_status === 'VERIFIED' ? 'Verified' : 'Pending'}
                  </div>
                </div>
              </div>
            </div>
          `).join('') : `
            <div style="padding:60px; text-align:center; color:var(--text-muted); width:100%; opacity:0.6;">
              <p>Your verified projects will appear here.</p>
              <button class="my-button main-btn small-btn" style="margin-top:16px;" onclick="showSection('upload')">Add Your First Project</button>
            </div>
          `}
        </div>
      </div>
    `;
    refreshIcons();
  } catch (error) {

  }
}

function renderProjectCard(project) {
  const verificationStatus = project.verification_status || 'PENDING';
  const projectScoreColor = getScoreColor(project.project_score || 0);
  const verificationScore = project.verification_score || 0;

  return `
    <div class="white-box" style="cursor:pointer;margin-bottom:var(--sp-4);" onclick="openProjectModal(${project.id})">
      <div class="spread-out" style="margin-bottom:var(--sp-3);">
        <div>
          <h4 style="margin-bottom:4px;">${project.project_name}</h4>
          <a href="${project.github_url}" target="_blank" style="font-size:.8rem;color:var(--text-muted);" onclick="event.stopPropagation()">
            <i data-lucide="git-branch" style="width:14px;height:14px;"></i> ${project.github_url.replace('https://github.com/', '')}
          </a>
        </div>
        <div style="text-align:center;">
          <div class="rank-tag" style="width:56px;height:56px;background:${projectScoreColor}22;border:2px solid ${projectScoreColor};color:${projectScoreColor};font-size:1rem;">${Math.round(project.project_score || 0)}</div>
          <div style="font-size:.7rem;color:var(--text-muted);margin-top:2px;">AI Score</div>
        </div>
      </div>
      <div class="spread-out" style="margin-bottom:var(--sp-3);">
        ${getVerificationBadge(verificationStatus)}
        <span style="font-size:.8rem;color:var(--text-secondary);">Verified: ${verificationScore}/100</span>
      </div>
      <div class="tag-list">
        ${(project.skills || []).filter(s => s.category !== 'pattern').slice(0,5).map(skill => `<span class="tag-item">${skill.name}</span>`).join('')}
      </div>
      <div class="spread-out" style="margin-top:var(--sp-3);">
        <span style="font-size:.75rem;color:var(--text-muted);">${formatDate(project.analyzed_at)}</span>
        <button class="my-button clear-btn small-btn" onclick="event.stopPropagation();reVerify(${project.id})"><i data-lucide="rotate-cw" style="width:12px;height:12px;"></i> Re-verify</button>
      </div>
    </div>`;
}

function renderProjectList() {
  const container = document.getElementById('projectList');
  if (allProjects.length === 0) {
    container.innerHTML = `<div class="nothing-here"><div class="nothing-icon"><i data-lucide="folder"></i></div><h3>No projects analyzed yet</h3><button class="my-button main-btn" style="margin-top:var(--sp-4);" onclick="showSection('upload')">Upload Project</button></div>`;
    return;
  }
  container.innerHTML = allProjects.map(project => renderProjectCard(project)).join('');
}

function setupFileDropZone() {
  const drop = document.getElementById('fileDrop');
  const input = document.getElementById('fileInput');
  if (!drop || !input) return;

  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('dragover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
  drop.addEventListener('drop', e => {
    e.preventDefault(); drop.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file) { input.files = e.dataTransfer.files; updateDropText(file); }
  });

  input.addEventListener('change', () => {
    if (input.files[0]) updateDropText(input.files[0]);
  });
}

function updateDropText(file) {
  document.getElementById('fileDropText').innerHTML =
    `<strong><i data-lucide="check-circle" style="color:var(--accent-green);vertical-align:text-bottom;"></i> ${file.name}</strong><br/><span style="color:var(--text-muted);font-size:.82rem;">${(file.size/1024/1024).toFixed(2)} MB</span>`;
  refreshIcons();
}

function setupUploadForm() {
  const form = document.getElementById('uploadForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('fileInput').files[0];
    if (!file) { showToast('Please select a ZIP file', 'error'); return; }

    const progressEl = document.getElementById('uploadProgress');
    const statusEl = document.getElementById('uploadStatus');
    const fillEl = document.getElementById('progressFill');

    progressEl.style.display = 'block';
    setLoading('uploadBtn', true, 'Uploading...');

    const steps = [
      [20, 'Uploading ZIP...'],
      [40, 'AI analyzing files...'],
      [65, 'Detecting tech stack...'],
      [80, 'Verifying GitHub...'],
      [95, 'Storing results...']
    ];

    let stepIdx = 0;
    const interval = setInterval(() => {
      if (stepIdx < steps.length) {
        fillEl.style.width = steps[stepIdx][0] + '%';
        statusEl.textContent = steps[stepIdx][1];
        stepIdx++;
      }
    }, 1200);

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('project_name', document.getElementById('uploadName').value.trim());
      formData.append('github_url', document.getElementById('uploadGithub').value.trim());

      const response = await API.uploadProject(formData);

      clearInterval(interval);
      fillEl.style.width = '100%';
      statusEl.textContent = 'Complete!';

      showToast('Project analyzed successfully!');
      form.reset();
      document.getElementById('fileDropText').innerHTML = '<strong>Click to select</strong> or drag & drop<br/><span style="color:var(--text-muted);font-size:.82rem;">ZIP files only · Max 10 MB</span>';

      setTimeout(async () => {
        progressEl.style.display = 'none';
        await loadProjects();
        showSection('projects');
      }, 1200);
    } catch (error) {
      clearInterval(interval);
      showToast(error.message || 'Upload failed', 'error');
      progressEl.style.display = 'none';
    } finally {
      setLoading('uploadBtn', false, '🚀 Analyze Project');
    }
  });
}

async function reVerify(projectId) {
  try {

    const response = await API.verifyProject(projectId);
    showToast(`Verification complete: ${response.verification.status} (${response.verification.verification_score}/100)`);
    await loadProjects();
  } catch (error) {
    showToast(error.message || 'Verification failed', 'error');
  }
}

function openProjectModal(projectId) {
  const project = allProjects.find(project => parseInt(project.id) === parseInt(projectId));
  if (!project) return;

  document.getElementById('modalProjectName').textContent = project.project_name;

  const verificationDetails = project.verification_details || [];
  const verificationScore = project.verification_score || 0;
  const verificationStatus = project.verification_status || 'PENDING';

  document.getElementById('modalProjectContent').innerHTML = `
    <div style="display:flex;flex-direction:column;gap:var(--sp-5);">
      <div class="spread-out">
        <div>
          ${getVerificationBadge(verificationStatus)}
          <div style="margin-top:6px;"><a href="${project.github_url}" target="_blank"><i data-lucide="git-branch" style="width:14px;height:14px;"></i> ${project.github_url}</a></div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:2rem;font-weight:800;color:var(--accent-primary);">${Math.round(project.project_score || 0)}</div>
          <div style="font-size:.75rem;color:var(--text-muted);">AI Score</div>
        </div>
      </div>

      <div style="background:rgba(255,255,255,0.03);border-radius:12px;padding:16px;">
        <div style="font-size:.85rem;font-weight:600;color:var(--text-secondary);margin-bottom:var(--sp-3);">🛡 GitHub Verification</div>
        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:0.85rem;">
          <span style="color:var(--text-muted);">Verification Score</span>
          <span style="font-weight:700;color:${getScoreColor(verificationScore)}">${verificationScore}/100</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:0.85rem;">
          <span style="color:var(--text-muted);">Ownership</span>
          <span>${project.ownership_score || 0}/30 pts</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:0.85rem;">
          <span style="color:var(--text-muted);">Contributor</span>
          <span>${project.contributor_score || 0}/20 pts</span>
        </div>
        <div style="display:flex;justify-content:space-between;padding:4px 0;font-size:0.85rem;">
          <span style="color:var(--text-muted);">Commit Ratio</span>
          <span>${project.commit_ratio || 0}%</span>
        </div>
        ${project.is_fork ? '<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:0.85rem;"><span style="color:var(--text-muted);">Fork Penalty</span><span style="color:var(--accent-yellow)">-20 pts</span></div>' : ''}
      </div>

      ${verificationDetails.length ? `<div>
        <div class="title-text">Details</div>
        ${verificationDetails.map(detail => `<div style="font-size:.85rem;color:var(--text-secondary);padding:4px 0;">✦ ${detail}</div>`).join('')}
      </div>` : ''}

      <div>
        <div class="title-text">Design Patterns Detected</div>
        <div style="margin-top:var(--sp-2);">
          ${(project.skills || []).filter(s => s.category === 'pattern').length ? 
            `<ul style="margin:0; padding-left:20px; color:var(--text-secondary); font-size:0.9rem; line-height:1.6;">
              ${project.skills.filter(s => s.category === 'pattern').map(skill => `<li>${skill.name}</li>`).join('')}
            </ul>` : 
            '<span style="color:var(--text-muted); font-size:0.85rem;">No design patterns detected</span>'
          }
        </div>
      </div>

      <div>
        <div class="title-text">Stats</div>
        <div style="font-size:.85rem;color:var(--text-secondary);">Analyzed: ${formatDate(project.analyzed_at)}</div>
      </div>
    </div>`;

  document.getElementById('projectModal').classList.add('open');
  refreshIcons();
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

window.showSkillProjects = function(skillName) {
  if (!currentProfileData || !currentProfileData.projects) return;
  
  const filteredProjects = currentProfileData.projects.filter(p => 
    p.skills.some(s => s.name.toLowerCase() === skillName.toLowerCase())
  );
  
  document.getElementById('skillModalTitle').textContent = `Projects involving ${skillName}`;
  const container = document.getElementById('skillModalContent');
  
  if (filteredProjects.length === 0) {
    container.innerHTML = '<div style="text-align:center;padding:40px;color:var(--text-muted);">No projects found for this skill.</div>';
  } else {
    container.innerHTML = filteredProjects.map(p => `
      <div class="white-box" style="margin-bottom:15px; background:rgba(255,255,255,0.02);">
        <div class="spread-out">
          <h4 style="margin:0;font-size:1.1rem;">${p.project_name}</h4>
          <div class="rank-tag" style="width:36px;height:36px;border-color:${getScoreColor(p.project_score)};color:${getScoreColor(p.project_score)};font-size:0.9rem;">${Math.round(p.project_score)}</div>
        </div>
        <div style="font-size:0.8rem;color:var(--text-muted);margin-top:5px;display:flex;align-items:center;gap:12px;">
          <span style="display:flex;align-items:center;gap:4px;"><i data-lucide="github" style="width:12px;"></i> ${p.github_url.split('/').pop()}</span>
          <a href="${p.github_url}" target="_blank" style="color:var(--accent-primary);display:flex;align-items:center;gap:4px;text-decoration:none;" onmouseover="this.style.textDecoration='underline'" onmouseout="this.style.textDecoration='none'">
            <i data-lucide="external-link" style="width:12px;"></i> View Repository
          </a>
        </div>
        <div class="tag-list" style="margin-top:10px;">
          ${p.skills.map(s => `<span class="tag-item" style="${s.name.toLowerCase() === skillName.toLowerCase() ? 'border-color:var(--accent-primary);color:var(--accent-primary);' : ''}">${s.name}</span>`).join('')}
        </div>
      </div>
    `).join('');
  }
  
  document.getElementById('skillProjectsModal').classList.add('open');
  if (window.lucide) lucide.createIcons();
};

function renderAllSkills(skills) {
  const container = document.getElementById('allSkillsList');
  if (!container) return;
  if (!skills || skills.length === 0) {
    container.innerHTML = '<span style="color:var(--text-muted);font-size:.85rem;">No skills yet</span>';
    return;
  }
  container.innerHTML = skills.map(skill => {
    const isVerified = skill.source === 'ai_analyzed';
    return `
      <span class="tag-item" style="display:inline-flex; align-items:center; gap:5px;">
        ${skill.name}
        ${isVerified ? '<i data-lucide="check-circle" style="width:12px; height:12px; color:#10b981;"></i>' : ''}
      </span>
    `;
  }).join('');
}

function addSkillManual() {
  const input = document.getElementById('newSkillInput');
  const skillName = input.value.trim();
  if (!skillName) return;

  const skills = skillName.split(',').map(s => s.trim()).filter(Boolean);
  skills.forEach(s => {
    if (!pendingSkills.find(ps => ps.name.toLowerCase() === s.toLowerCase())) {
      pendingSkills.push({ name: s, confidence: 80 });
    }
  });

  renderPendingSkills();
  input.value = '';
}

function renderPendingSkills() {
  document.getElementById('manualSkillsList').innerHTML = pendingSkills.map((s, i) =>
    `<span class="tag-item" style="cursor:pointer;" onclick="removeSkill(${i})">${s.name} <i data-lucide="x" style="width:12px;height:12px;"></i></span>`
  ).join('');
  refreshIcons();

  if (pendingSkills.length > 0) {
    if (!document.getElementById('saveSkillsBtn')) {
      const btn = document.createElement('button');
      btn.id = 'saveSkillsBtn';
      btn.className = 'my-button main-btn small-btn';
      btn.style.marginTop = 'var(--sp-3)';
      btn.textContent = `Save ${pendingSkills.length} Skill(s)`;
      btn.onclick = saveSkills;
      document.getElementById('manualSkillsList').after(btn);
    } else {
      document.getElementById('saveSkillsBtn').textContent = `Save ${pendingSkills.length} Skill(s)`;
    }
  }
}

function removeSkill(i) {
  pendingSkills.splice(i, 1);
  renderPendingSkills();
}

document.getElementById('newSkillInput')?.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); addSkillManual(); }
});

async function saveSkills() {
  if (pendingSkills.length === 0) return;
  try {
    await API.addSkills(pendingSkills);
    showToast(`✅ ${pendingSkills.length} skills saved`);
    pendingSkills = [];
    renderPendingSkills();
    const profile = await API.getProfile();
    renderAllSkills(profile.user.skills || []);
  } catch (err) {
    showToast(err.message || 'Failed to save skills', 'error');
  }
}

async function saveProfile() {
  const name = currentUser.name;
  const github_username = document.getElementById('githubInput').value.trim();
  const bio = document.getElementById('bioInput').value.trim();

  if (!validateForm({ name, github_username, bio }, ['name', 'github_username'])) return;

  try {
    await API.updateProfile({ name, github_username, bio });
    showToast('✅ Profile saved');
    renderProfile();
  } catch (err) {
    showToast(err.message || 'Save failed', 'error');
  }
}

window.saveProfileBio = async function(newBio) {
  if (newBio === currentUser.bio) return;
  try {
    await API.updateProfile({ 
      name: currentUser.name, 
      github_username: currentUser.github_username,
      bio: newBio.trim() 
    });
    currentUser.bio = newBio.trim();

    if (document.getElementById('bioInput')) {
      document.getElementById('bioInput').value = newBio.trim();
    }
  } catch (err) {
    showToast('Failed to update bio', 'error');
  }
};

window.uploadAvatar = async function(input) {
  const file = input.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('avatar', file);

  try {

    const response = await API.uploadAvatar(formData);
    currentUser.avatar_url = response.avatar_url;
    
    const smallAvatar = document.getElementById('userAvatarSmall');
    if (smallAvatar) {
        smallAvatar.innerHTML = `<img src="${fixUrl(response.avatar_url)}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" />`;
    }
    

    renderProfile();
  } catch (err) {
    showToast('Failed to upload avatar', 'error');
  }
};

async function loadApplications() {
  try {
    const res = await API.getMyApplications();
    const apps = res.applications || [];
    
    const shortlistedApps = apps.filter(a => a.status === 'shortlisted');
    if (shortlistedApps.length > 0 && !sessionStorage.getItem('sp_match_notified')) {
      showToast(`Congratulations! You have ${shortlistedApps.length} new match(es)! 🚀`, 'info');
      sessionStorage.setItem('sp_match_notified', '1');
    }

    const container = document.getElementById('applicationList');
    if (apps.length === 0) {
      container.innerHTML = `<div class="nothing-here"><div class="nothing-icon"><i data-lucide="file-text"></i></div><h3>No applications yet</h3><button class="my-button main-btn" style="margin-top:var(--sp-4);" onclick="window.location.href='jobs.html'">Browse Jobs</button></div>`;
      refreshIcons();
      return;
    }
    const statusColors = { pending:'var(--text-muted)', reviewed:'var(--accent-blue)', shortlisted:'var(--accent-green)', rejected:'var(--accent-red)' };
    const statusIcons  = { pending:'clock', reviewed:'eye', shortlisted:'check-circle', rejected:'x-circle' };
    const statusLabels = { pending:'Pending Review', reviewed:'Reviewed', shortlisted:'Shortlisted', rejected:'Not Selected' };
    container.innerHTML = apps.map(app => {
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
      const missingSkills = parseSkills(app.missing_skills);
      const statusIcon  = statusIcons[app.status] || 'clock';
      const statusColor = statusColors[app.status] || 'var(--text-muted)';
      const statusLabel = statusLabels[app.status] || app.status;

      let feedbackIcon = 'sparkles';
      if (app.feedback && app.feedback.startsWith('Excellent')) feedbackIcon = 'trophy';
      else if (app.feedback && app.feedback.startsWith('Good')) feedbackIcon = 'thumbs-up';
      else if (app.feedback && app.feedback.startsWith('Moderate')) feedbackIcon = 'trending-up';
      else if (app.feedback && app.feedback.startsWith('This role')) feedbackIcon = 'info';

      return `<div class="white-box" style="margin-bottom:var(--sp-4);">
        <div class="spread-out" style="margin-bottom:var(--sp-3);">
          <div>
            <h4>${app.title}</h4>
            <div style="font-size:.82rem;color:var(--text-muted);">${app.company_name} · ${app.job_type}</div>
          </div>
          <div style="text-align:right;">
            <span class="little-tag" style="background:${statusColor}22;color:${statusColor};border:1px solid ${statusColor}44;font-size:.78rem;padding:4px 12px;">
              <i data-lucide="${statusIcon}" style="width:13px;height:13px;vertical-align:text-bottom;"></i> ${statusLabel}
            </span>
          </div>
        </div>
        ${app.feedback ? `<div style="margin-top:var(--sp-2);background:linear-gradient(135deg,rgba(108,99,255,0.08),rgba(16,185,129,0.06));border:1px solid rgba(108,99,255,0.15);border-radius:var(--r-md);padding:var(--sp-4);">
          <div style="font-size:.78rem;font-weight:700;color:var(--accent-primary);margin-bottom:6px;display:flex;align-items:center;gap:6px;">
            <i data-lucide="${feedbackIcon}" style="width:16px;height:16px;"></i> AI Profile Feedback
          </div>
          <div style="font-size:.85rem;color:var(--text-secondary);line-height:1.6;">${app.feedback}</div>
        </div>` : ''}
        ${(missingSkills && missingSkills.length > 0) ? `<div style="margin-top:var(--sp-3);">
          <div style="font-size:.75rem;font-weight:600;color:var(--text-muted);margin-bottom:6px;">Skills to develop:</div>
          <div class="tag-list">${missingSkills.map(s => `<span class="little-tag red-tag" style="font-size:.75rem;">${s}</span>`).join('')}</div>
        </div>` : ''}
        <div class="spread-out" style="margin-top:var(--sp-3);">
          <div>
            ${app.deadline ? `<span style="font-size:.75rem;color:var(--accent-red);"><i data-lucide="calendar" style="width:12px;height:12px;vertical-align:text-bottom;"></i> Deadline: ${formatDate(app.deadline)}</span>` : ''}
          </div>
          <span style="font-size:.75rem;color:var(--text-muted);">Applied: ${formatDate(app.applied_at)}</span>
        </div>
      </div>`;
    }).join('');
    refreshIcons();
  } catch {}
}

window.openModal = function(id) {
  document.getElementById(id).classList.add('open');
};

window.saveExperience = async function(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  Object.keys(data).forEach(k => { if (data[k] === '') data[k] = null; });
  
  try {

    await API.addExperience(data);
    showToast('✅ Experience added');
    closeModal('experienceModal');
    form.reset();
    await loadProjects(); 
  } catch (err) {
    showToast('Failed to save experience', 'error');
  }
};

window.saveCertification = async function(e) {
  e.preventDefault();
  const form = e.target;
  const formData = new FormData(form);
  const data = Object.fromEntries(formData.entries());
  Object.keys(data).forEach(k => { if (data[k] === '') data[k] = null; });
  
  try {

    await API.addCertification(data);
    showToast('✅ Certification added');
    closeModal('certificationModal');
    form.reset();
    await loadProjects(); 
  } catch (err) {
    showToast('Failed to save certification', 'error');
  }
};

window.viewAllExperiences = function() {
  const container = document.getElementById('allExperiencesContent');
  const exps = currentUser.experiences || [];
  container.innerHTML = exps.map(exp => `
    <div style="margin-bottom:20px; border-bottom:1px solid rgba(255,255,255,0.05); padding-bottom:15px;">
      <div style="font-weight:800; font-size:1.1rem; color:var(--text-primary);">${exp.title}</div>
      <div style="color:var(--accent-primary); font-weight:600; margin: 4px 0; font-size:0.95rem;">${exp.company}</div>
      <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:10px; display:flex; align-items:center; gap:8px;">
        <i data-lucide="calendar" style="width:14px;"></i>
        ${formatMonthYear(exp.start_date) || 'Unknown'} - 
        ${formatMonthYear(exp.end_date) || 'Present'} 
        ${exp.location ? `· <i data-lucide="map-pin" style="width:14px;"></i> ${exp.location}` : ''}
      </div>
      ${exp.description ? `<div style="font-size:0.85rem; color:var(--text-secondary); line-height:1.6; white-space: pre-wrap;">${exp.description}</div>` : ''}
    </div>
  `).join('');
  openModal('allExperiencesModal');
  if (window.lucide) lucide.createIcons();
};

window.viewAllCertifications = function() {
  const container = document.getElementById('allCertificationsContent');
  const certs = currentUser.certifications || [];
  container.innerHTML = certs.map(cert => `
    <div style="margin-bottom:20px; border-bottom:1px solid rgba(255,255,255,0.05); padding-bottom:15px;">
      <div style="font-weight:800; font-size:1.1rem; color:var(--text-primary);">${cert.name}</div>
      <div style="color:var(--accent-green); font-weight:600; margin: 4px 0; font-size:0.95rem;">${cert.issuing_organization}</div>
      <div style="font-size:0.8rem; color:var(--text-muted); margin-bottom:10px; display:flex; align-items:center; gap:8px;">
        <i data-lucide="award" style="width:14px;"></i>
        Issued ${formatMonthYear(cert.issue_date) || 'Unknown'}
        ${cert.expiration_date ? `· Expires ${formatMonthYear(cert.expiration_date)}` : '· No Expiration'}
      </div>
      ${cert.credential_id ? `<div style="font-size:0.75rem; color:var(--text-muted); font-family:monospace; margin-bottom:8px;">ID: ${cert.credential_id}</div>` : ''}
      ${cert.credential_url ? `<a href="${cert.credential_url}" target="_blank" class="my-button clear-btn small-btn" style="margin-top:10px; padding: 4px 10px; display:inline-flex; align-items:center; gap:6px;">View Credentials <i data-lucide="external-link" style="width:14px;"></i></a>` : ''}
    </div>
  `).join('');
  openModal('allCertificationsModal');
  if (window.lucide) lucide.createIcons();
};

function formatMonthYear(dateStr) {
  if (!dateStr || dateStr === '0000-00-00') return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

function doLogout() {
  clearAuth();
  window.location.href = 'index.html';
}
