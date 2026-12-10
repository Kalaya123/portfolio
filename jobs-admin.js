
/* Zunovex Global Jobs: private admin login and job moderation */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);

  if (
    !window.supabase ||
    !window.ZUNOVEX_SUPABASE_URL ||
    !window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  ) {
    $('login-message').textContent =
      'Supabase configuration is missing.';
    return;
  }

  const client = window.supabase.createClient(
    window.ZUNOVEX_SUPABASE_URL,
    window.ZUNOVEX_SUPABASE_PUBLISHABLE_KEY
  );

  let rows = [];
  let filter = 'pending';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));

  const safeLink = s => {
    try {
      const u = new URL(s);
      return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
    } catch {
      return '';
    }
  };

  function detail(label, value) {
    return value
      ? `<p><strong>${label}:</strong> ${esc(value)}</p>`
      : '';
  }

  async function load() {
    $('dashboard-message').textContent =
      'Loading job submissions…';

    const { data, error } = await client
      .from('job_listings')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      $('dashboard-message').textContent =
        'Could not load jobs: ' + error.message;
      return;
    }

    rows = data || [];
    render();
  }

  function render() {
    const list = filter === 'all'
      ? rows
      : rows.filter(r => r.status === filter);

    $('dashboard-message').textContent =
      list.length + ' ' + filter + ' job submission(s).';

    if (!list.length) {
      $('job-items').innerHTML =
        '<p class="muted">No jobs in this section.</p>';
      return;
    }

    $('job-items').innerHTML = list.map(j => {
      const app = safeLink(j.application_url);
      const web = safeLink(j.company_website);

      const actions = j.status === 'pending'
        ? `
          <button class="success"
            data-action="approved"
            data-id="${esc(j.id)}">Approve</button>

          <button class="danger"
            data-action="rejected"
            data-id="${esc(j.id)}">Reject</button>
        `
        : `
          <button class="secondary"
            data-action="pending"
            data-id="${esc(j.id)}">Return to pending</button>
        `;

      return `
        <article class="item">

          <div class="top">
            <h3>${esc(j.job_title)}</h3>
            <span class="status ${esc(j.status)}">
              ${esc(j.status)}
            </span>
          </div>

          <p><strong>${esc(j.company_name)}</strong></p>

          ${detail('Country', j.country)}
          ${detail('Location', j.job_location)}
          ${detail('Category', j.category)}
          ${detail('Employment type', j.job_type)}
          ${detail('Work mode', j.work_mode)}
          ${detail('Salary', j.salary_text)}
          ${detail('Application email', j.application_email)}

          ${app
            ? `<p><strong>Application link:</strong>
                <a href="${esc(app)}" target="_blank"
                rel="noopener noreferrer">Open link</a></p>`
            : ''}

          ${web
            ? `<p><strong>Company website:</strong>
                <a href="${esc(web)}" target="_blank"
                rel="noopener noreferrer">Open website</a></p>`
            : ''}

          <p><strong>Description:</strong></p>
          <div style="white-space:pre-wrap">
            ${esc(j.description)}
          </div>

          ${j.requirements
            ? `<p><strong>Requirements:</strong></p>
               <div style="white-space:pre-wrap">
                 ${esc(j.requirements)}
               </div>`
            : ''}

          <p class="muted">
            Submitted: ${j.created_at
              ? new Date(j.created_at).toLocaleString()
              : 'Unknown'}
          </p>

          <div class="actions">${actions}</div>

        </article>
      `;
    }).join('');
  }

  async function verify(user) {
    const { data, error } = await client.rpc('is_directory_admin');

    if (error || data !== true) {
      await client.auth.signOut();

      $('login-message').textContent =
        'This account is not registered as a Zunovex administrator.';

      return false;
    }

    $('login-panel').classList.add('hidden');
    $('dashboard').classList.remove('hidden');

    $('identity').textContent =
      'Signed in as ' + (user.email || 'administrator');

    await load();
    return true;
  }

  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();

    const b = $('login-button');
    b.disabled = true;
    $('login-message').textContent = 'Signing in…';

    const { data, error } = await client.auth.signInWithPassword({
      email: $('admin-email').value.trim(),
      password: $('admin-password').value
    });

    b.disabled = false;

    if (error) {
      $('login-message').textContent = error.message;
      return;
    }

    await verify(data.user);
  });

  $('job-items').addEventListener('click', async e => {
    const b = e.target.closest('button[data-action]');
    if (!b) return;

    const status = b.dataset.action;
    const id = b.dataset.id;

    if (
      status === 'approved' &&
      !confirm('Approve this job and publish it on the public Global Jobs page?')
    ) return;

    if (
      status === 'rejected' &&
      !confirm('Reject this job submission?')
    ) return;

    b.disabled = true;

    const { error } = await client
      .from('job_listings')
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      alert('Could not update job: ' + error.message);
      b.disabled = false;
      return;
    }

    // Send an employer notification after approval or rejection.
    // Returning a job to pending does not trigger an email.
    if (status === 'approved' || status === 'rejected') {
      try {
        const { error: notificationError } =
          await client.functions.invoke('smart-worker', {
            body: {
              event: 'job_status_changed',
              submission_id: id
            }
          });

        if (notificationError) {
          console.error(
            'Job status email notification failed:',
            notificationError
          );

          alert(
            'The job status was updated, but the employer email notification could not be sent.'
          );
        }
      } catch (notificationError) {
        console.error(
          'Job status email notification failed:',
          notificationError
        );

        alert(
          'The job status was updated, but the employer email notification could not be sent.'
        );
      }
    }

    await load();
  });

  document.querySelectorAll('[data-filter]').forEach(b => {
    b.addEventListener('click', () => {
      filter = b.dataset.filter;

      document.querySelectorAll('[data-filter]').forEach(x => {
        x.classList.toggle('active', x === b);
        x.classList.toggle('secondary', x !== b);
      });

      render();
    });
  });

  $('refresh').addEventListener('click', load);

  $('sign-out').addEventListener('click', async () => {
    await client.auth.signOut();

    $('dashboard').classList.add('hidden');
    $('login-panel').classList.remove('hidden');
    $('admin-password').value = '';
    $('login-message').textContent = 'You have signed out.';
  });

  client.auth.getSession().then(async ({ data, error }) => {
    if (error) {
      $('login-message').textContent = error.message;
      return;
    }

    if (data.session) {
      await verify(data.session.user);
    }
  });
})();

