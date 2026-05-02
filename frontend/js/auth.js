
if (isLoggedIn()) {
  const user = getUser();
  window.location.href = user.role === 'recruiter' ? 'recruiter.html' : 'applicant.html';
}

function switchTab(tab) {
  document.getElementById('loginTab').classList.toggle('selected', tab === 'login');
  document.getElementById('registerTab').classList.toggle('selected', tab === 'register');
  const tabButtons = document.querySelectorAll('#authTabs .tab-item');
  if (tabButtons.length >= 2) {
    tabButtons[0].classList.toggle('selected', tab === 'login');
    tabButtons[1].classList.toggle('selected', tab === 'register');
  }
}

document.querySelectorAll('.role-box').forEach(roleOption => {
  roleOption.addEventListener('click', () => {
    document.querySelectorAll('.role-box').forEach(option => option.classList.remove('selected'));
    roleOption.classList.add('selected');
  });
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  setLoading('loginBtn', true, 'Signing in...');
  try {
    const response = await API.login({
      email: document.getElementById('loginEmail').value.trim(),
      password: document.getElementById('loginPassword').value
    });
    setUser(response.user);
    showToast('Welcome back, ' + response.user.name + '!');
    setTimeout(() => {
      window.location.href = response.user.role === 'recruiter' ? 'recruiter.html' : 'applicant.html';
    }, 600);
  } catch (error) {
    showToast(error.message || 'Login failed', 'error');
  } finally {
    setLoading('loginBtn', false, 'Sign In');
  }
});

document.getElementById('registerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const role = document.querySelector('input[name="role"]:checked').value;
  setLoading('registerBtn', true, 'Creating account...');
  try {
    const response = await API.register({
      name: document.getElementById('regName').value.trim(),
      email: document.getElementById('regEmail').value.trim(),
      password: document.getElementById('regPassword').value,
      role,
      github_username: document.getElementById('regGithub').value.trim() || null
    });
    setUser(response.user);
    showToast('Account created! Welcome to SkillProof');
    setTimeout(() => {
      window.location.href = role === 'recruiter' ? 'recruiter.html' : 'applicant.html';
    }, 700);
  } catch (error) {
    showToast(error.message || 'Registration failed', 'error');
  } finally {
    setLoading('registerBtn', false, 'Create Account');
  }
});
