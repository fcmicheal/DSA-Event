import { createBooking, getEvent, pay } from '../api.js';
import { HOLD_DURATION_MS } from '../mockData.js';
import { el, formatEventDate, formatPrice } from '../ui.js';

const page = document.querySelector('#event-page');
const eventId = new URLSearchParams(window.location.search).get('id');
let countdownTimer;

function errorText(error) {
  return error.error?.message ?? error.message ?? 'Something went wrong. Please try again.';
}

function ticketTier(tier) {
  const soldOut = tier.seatsLeft <= 0;
  const quantityId = `quantity-${tier.id}`;
  const maximum = Math.min(10, tier.seatsLeft);
  const quantity = el('input', {
    id: quantityId,
    name: 'quantity',
    type: 'number',
    min: '1',
    max: String(maximum),
    step: '1',
    value: '1',
    required: true,
    disabled: soldOut,
    inputMode: 'numeric'
  });
  const form = el('form', {
    className: `tier-card${soldOut ? ' tier-sold-out' : ''}`,
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      const selectedQuantity = Number(quantity.value);
      const button = form.querySelector('button[type="submit"]');
      const message = form.querySelector('[role="alert"]');
      message.textContent = '';
      button.disabled = true;
      try {
        const booking = await createBooking({ tierId: tier.id, quantity: selectedQuantity });
        showCheckout(booking, tier.name);
      } catch (error) {
        message.textContent = errorText(error);
      } finally {
        button.disabled = soldOut;
      }
    }
  }, [
    el('div', { className: 'tier-heading' }, [
      el('div', {}, [
        el('h3', {}, tier.name),
        el('p', { className: 'tier-seats' }, soldOut ? 'Sold out' : `${tier.seatsLeft} seats left`)
      ]),
      el('p', { className: 'tier-price' }, formatPrice(tier.priceCents))
    ]),
    el('p', { className: 'tier-note' }, 'Price per ticket'),
    el('div', { className: 'tier-actions' }, [
      el('div', { className: 'quantity-field' }, [
        el('label', { htmlFor: quantityId }, 'Quantity'),
        quantity
      ]),
      el('button', {
        className: 'button button-dark',
        type: 'submit',
        disabled: soldOut
      }, soldOut ? 'Sold out' : 'Book tickets')
    ]),
    el('p', { className: 'form-error', role: 'alert', 'aria-live': 'polite' })
  ]);
  return form;
}

function showCheckout(booking, tierName) {
  if (countdownTimer) clearInterval(countdownTimer);
  const previous = page.querySelector('#checkout');
  if (previous) previous.remove();

  const countdown = el('p', { className: 'countdown', role: 'timer', 'aria-live': 'polite' });
  const errorMessage = el('p', { className: 'form-error', role: 'alert', 'aria-live': 'assertive' });
  const paymentForm = el('form', {
    className: 'payment-form',
    onsubmit: async (submitEvent) => {
      submitEvent.preventDefault();
      errorMessage.textContent = '';
      const submitButton = paymentForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      try {
        const paidBooking = await pay(booking.reference, {
          paymentToken: paymentForm.elements.paymentToken.value
        });
        clearInterval(countdownTimer);
        const receipt = el('div', { className: 'receipt', role: 'status' }, [
          el('p', { className: 'eyebrow' }, 'You’re all set'),
          el('h3', {}, 'Your tickets are confirmed'),
          el('p', {}, `${paidBooking.quantity} × ${tierName} · ${formatPrice(paidBooking.amountCents)}`),
          el('p', { className: 'booking-reference' }, `Booking reference: ${paidBooking.reference}`),
          el('a', { className: 'button button-outline', href: '/' }, 'Browse more events')
        ]);
        paymentForm.replaceWith(receipt);
        countdown.textContent = 'Payment complete. Your seats are confirmed.';
      } catch (error) {
        errorMessage.textContent = errorText(error);
        submitButton.disabled = false;
      }
    }
  }, [
    el('div', { className: 'checkout-summary' }, [
      el('div', {}, [
        el('p', { className: 'eyebrow' }, 'Your booking'),
        el('h3', {}, `${booking.quantity} × ${tierName}`),
        el('p', { className: 'booking-reference' }, `Reference ${booking.reference}`)
      ]),
      el('strong', { className: 'checkout-total' }, formatPrice(booking.amountCents))
    ]),
    countdown,
    el('p', { className: 'payment-hint' }, 'Choose a mock card outcome. No card details or real payment are used.'),
    el('div', { className: 'filter-field' }, [
      el('label', { htmlFor: 'payment-token' }, 'Mock card'),
      el('select', { id: 'payment-token', name: 'paymentToken' }, [
        el('option', { value: 'tok_success' }, 'Successful card'),
        el('option', { value: 'tok_declined' }, 'Declined card (for testing)')
      ])
    ]),
    errorMessage,
    el('button', { className: 'button button-dark', type: 'submit' }, 'Pay securely')
  ]);

  const checkout = el('section', { id: 'checkout', className: 'checkout-panel', 'aria-labelledby': 'checkout-heading' }, [
    el('p', { className: 'eyebrow' }, 'Almost there'),
    el('h2', { id: 'checkout-heading' }, 'Checkout'),
    paymentForm
  ]);
  page.append(checkout);
  checkout.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const expiresAt = Date.parse(booking.createdAt) + HOLD_DURATION_MS;
  const updateCountdown = () => {
    const remaining = Math.max(0, expiresAt - Date.now());
    if (remaining === 0) {
      countdown.textContent = 'Your seat hold has expired. Please start a new booking.';
      countdown.classList.add('countdown-expired');
      paymentForm.querySelector('button[type="submit"]').disabled = true;
      clearInterval(countdownTimer);
      return;
    }
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    countdown.textContent = `Seats held for ${minutes}:${String(seconds).padStart(2, '0')} more`;
  };
  updateCountdown();
  countdownTimer = setInterval(updateCountdown, 1000);
}

function renderEvent(event) {
  document.title = `${event.title} · Gather`;
  page.replaceChildren(
    el('a', { className: 'back-link', href: '/' }, '← All events'),
    el('section', { className: 'event-hero' }, [
      el('p', { className: 'eyebrow' }, `${event.city} · ${formatEventDate(event.startsAt)}`),
      el('h1', {}, event.title),
      el('p', { className: 'event-venue event-venue-large' }, event.venue)
    ]),
    el('section', { className: 'tickets-section', 'aria-labelledby': 'tickets-heading' }, [
      el('div', { className: 'section-heading' }, [
        el('div', {}, [
          el('p', { className: 'eyebrow' }, 'Choose your experience'),
          el('h2', { id: 'tickets-heading' }, 'Tickets')
        ]),
        el('p', { className: 'tier-note' }, 'All prices are per ticket')
      ]),
      el('div', { className: 'tier-list' }, event.tiers.map(ticketTier))
    ])
  );
}

if (!eventId) {
  page.replaceChildren(
    el('p', { className: 'form-error', role: 'alert' }, 'No event was selected.'),
    el('a', { className: 'button button-outline', href: '/' }, 'Browse events')
  );
} else {
  try {
    renderEvent(await getEvent(eventId));
  } catch (error) {
    page.replaceChildren(
      el('p', { className: 'form-error', role: 'alert' }, errorText(error)),
      el('a', { className: 'button button-outline', href: '/' }, 'Browse events')
    );
  }
}
