import { cancelBooking, getCurrentUser, listBookings } from '../api.js';
import { clearSession, getToken } from '../session.js';
import { el, formatPrice } from '../ui.js';

const status = document.querySelector('#tickets-status');
const list = document.querySelector('#ticket-list');
const logoutButton = document.querySelector('#logout-button');

logoutButton.addEventListener('click', () => {
  clearSession();
  window.location.assign('/login.html');
});

function message(error) {
  status.replaceChildren(
    document.createTextNode(error.message || 'Unable to load your tickets. '),
    el('a', { href: '/login.html' }, 'Log in')
  );
  status.className = 'form-error';
}

async function loadBookings() {
  status.textContent = 'Loading your tickets…';
  status.className = 'loading-message';
  list.replaceChildren();
  try {
    const user = await getCurrentUser();
    if (user.role !== 'attendee') {
      throw new Error('Only attendee accounts can view tickets.');
    }
    logoutButton.hidden = false;
    const { bookings } = await listBookings();
    status.textContent = bookings.length ? '' : 'You do not have any bookings yet.';
    for (const booking of bookings) {
      const card = el('article', { className: 'booking-card' }, [
        el('h2', {}, `Booking ${booking.reference}`),
        el('p', {}, `Event ${booking.eventId} · Ticket tier ${booking.tierId}`),
        el('p', {}, `${booking.quantity} ticket(s) · ${formatPrice(booking.amountCents)}`),
        el('p', {}, `Status: ${booking.status}`)
      ]);
      if (booking.status === 'pending') {
        const cancel = el('button', { className: 'button button-outline', type: 'button' }, 'Cancel booking');
        cancel.addEventListener('click', async () => {
          cancel.disabled = true;
          try {
            await cancelBooking(booking.reference);
            await loadBookings();
          } catch (error) {
            status.textContent = error.message || 'Unable to cancel this booking.';
            cancel.disabled = false;
          }
        });
        card.append(cancel);
      }
      list.append(card);
    }
  } catch (error) {
    if (error.status === 401) clearSession();
    message(error);
  }
}

if (!getToken()) {
  message(new Error('Log in as an attendee to view your tickets.'));
} else {
  await loadBookings();
}
