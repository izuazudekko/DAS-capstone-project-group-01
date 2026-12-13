import { api } from '/js/api.js';
import { requireUser } from '/js/session.js';

const user = requireUser('organizer');
if (user) {
  const loading = document.querySelector('#loading');
  const error = document.querySelector('#error');

  async function run(action) {
    loading.hidden = false;
    error.textContent = '';
    try {
      await action();
      await load();
    } catch (err) {
      error.textContent = err.message;
    } finally {
      loading.hidden = true;
    }
  }

  async function load() {
    const events = await api('/api/events/mine');
    const container = document.querySelector('#events');
    container.replaceChildren(...events.map((event) => {
      const card = document.createElement('article');
      card.className = 'card';
      const title = document.createElement('h3');
      title.textContent = event.title;
      const location = document.createElement('p');
      location.textContent = `${event.city} — ${event.venue}`;
      const status = document.createElement('p');
      status.textContent = `Status: ${event.status}`;
      card.append(title, location, status);

      const tierForm = document.createElement('form');
      tierForm.innerHTML = `<label>Tier name <input name="name" required></label><label>Price cents <input name="priceCents" type="number" min="0" required></label><label>Capacity <input name="capacity" type="number" min="1" required></label><button class="button" type="submit">Add tier</button>`;
      tierForm.addEventListener('submit', (eventSubmit) => {
        eventSubmit.preventDefault();
        const data = new FormData(tierForm);
        run(() => api(`/api/events/${event.id}/tiers`, {
          method: 'POST',
          body: {
            name: data.get('name'),
            priceCents: Number(data.get('priceCents')),
            capacity: Number(data.get('capacity')),
          },
        }));
      });
      card.append(tierForm);

      const publish = document.createElement('button');
      publish.className = 'button';
      publish.textContent = event.status === 'published' ? 'Unpublish' : 'Publish';
      publish.addEventListener('click', () => run(() => api(
        `/api/events/${event.id}/${event.status === 'published' ? 'unpublish' : 'publish'}`,
        { method: 'POST' },
      )));
      card.append(publish);
      return card;
    }));
  }

  document.querySelector('#event-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const startsAt = new Date(document.querySelector('#startsAt').value).toISOString();
    run(() => api('/api/events', {
      method: 'POST',
      body: {
        title: document.querySelector('#title').value,
        city: document.querySelector('#city').value,
        venue: document.querySelector('#venue').value,
        description: document.querySelector('#description').value,
        startsAt,
      },
    }));
  });
  load().catch((err) => { error.textContent = err.message; });
}
