const  PAYSTACK_PUBLIC_KEY = 'pk_test_cffccd0b7e66737ab719614ae096dd2dd6e870d4';

const DEPOSIT_KES = 500;
const STORAGE_KEY = 'afyacare-bookings';
const SUPABASE_URL = 'https://hocktiflgpoapbzme.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_HOd7Cbx87tTOi1K2VtVSuQ_lECYpi_R';
const supabaseClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;


const form = document.querySelector('#booking-form');
const payButton = document.querySelector('#pay-button');
const demoButton = document.querySelector('#demo-button');
const paymentError = document.querySelector('#payment-error');
const serviceSelect = document.querySelector('#service-select');
const dateInput = document.querySelector('#appointment-date');
const receipt = document.querySelector('#receipt');
const appointmentsList = document.querySelector('#appointments-list');

function localDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

dateInput.min = localDateInputValue(new Date());
document.querySelector('#current-year').textContent = new Date().getFullYear();

document.querySelectorAll('.select-service').forEach((button) => {
  button.addEventListener('click', () => {
    serviceSelect.value = button.dataset.service;
    document.querySelector('#booking').scrollIntoView({ behavior: 'smooth' });
    serviceSelect.focus({ preventScroll: true });
  });
});

function setPaymentError(message) {
  paymentError.textContent = message;
  paymentError.hidden = !message;
}

function getBookingDetails() {
  if (!form.reportValidity()) return null;

  const values = new FormData(form);
  return {
    name: String(values.get('name')).trim(),
    phone: String(values.get('phone')).trim(),
    email: String(values.get('email')).trim(),
    service: String(values.get('service')),
    date: String(values.get('date')),
    time: String(values.get('time'))
  };
}

function createReference() {
  const randomPart = window.crypto && window.crypto.getRandomValues
    ? window.crypto.getRandomValues(new Uint32Array(1))[0] % 100000
    : Math.floor(Math.random() * 100000);
  return `AFC-${String(randomPart).padStart(5, '0')}`;
}

function readBookings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch (error) {
    console.error('Unable to read saved AfyaCare bookings.', error);
    setPaymentError('Saved appointments could not be read from this browser. You can still complete a new booking.');
    return [];
  }
}

function saveBooking(details, paymentType) {
  const booking = {
    ...details,
    reference: createReference(),
    deposit: DEPOSIT_KES,
    paymentType,
    confirmedAt: new Date().toISOString()
  };

  try {
    const bookings = readBookings();
    bookings.unshift(booking);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
  } catch (error) {
    console.error('Unable to save AfyaCare booking.', error);
    setPaymentError('Your booking was confirmed, but this browser could not save it. Please keep a note of your reference.');
  }
  if (supabaseClient) {
    supabaseClient
      .from('bookings')
      .insert([
        {
          patient_name: booking.name,
          phone: booking.phone,
          email: booking.email,
          service: booking.service,
          appointment_date: booking.date,
          appointment_time: booking.time,
          notes: `Ref: ${booking.reference} | Type: ${booking.paymentType}`,
          status: booking.paymentType === 'paystack' ? 'paid' : 'demo'
        }
      ])
      .then(({ error }) => {
        if (error) {
          console.error('Supabase insert error:', error);
        }
      });
  } else {
    console.warn('Supabase is unavailable; the booking was saved only in this browser.');
  }

  showReceipt(booking);
  renderBookings();
}

function formatAppointmentDate(value) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('en-KE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function showReceipt(booking) {
  const fields = [
    ['Booking reference', booking.reference],
    ['Service', booking.service],
    ['Appointment', `${formatAppointmentDate(booking.date)} · ${booking.time}`],
    ['Patient', booking.name],
    ['Deposit', `KES ${booking.deposit} · ${booking.paymentType}`]
  ];
  const details = document.querySelector('#receipt-details');
  details.replaceChildren(...fields.map(([label, value]) => {
    const wrapper = document.createElement('div');
    const term = document.createElement('dt');
    const description = document.createElement('dd');
    term.textContent = label;
    description.textContent = value;
    wrapper.append(term, description);
    return wrapper;
  }));
  form.hidden = true;
  receipt.hidden = false;
  setPaymentError('');
  receipt.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderBookings() {
  const bookings = readBookings();
  if (bookings.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-appointments';
    empty.textContent = 'No appointments yet. Book a visit and your confirmed appointment will appear here.';
    appointmentsList.replaceChildren(empty);
    return;
  }

  const cards = bookings.map((booking) => {
    const card = document.createElement('article');
    card.className = 'appointment-item';

    const dateBox = document.createElement('div');
    dateBox.className = 'appointment-date';
    const month = document.createElement('span');
    const day = document.createElement('span');
    const parsedDate = new Date(`${booking.date}T12:00:00`);
    month.textContent = parsedDate.toLocaleDateString('en-KE', { month: 'short' });
    day.textContent = parsedDate.toLocaleDateString('en-KE', { day: '2-digit' });
    dateBox.append(month, day);

    const info = document.createElement('div');
    info.className = 'appointment-info';
    const service = document.createElement('strong');
    const time = document.createElement('span');
    service.textContent = booking.service;
    time.textContent = `${formatAppointmentDate(booking.date)} · ${booking.time}`;
    info.append(service, time);

    const reference = document.createElement('span');
    reference.className = 'appointment-reference';
    reference.textContent = booking.reference;
    card.append(dateBox, info, reference);
    return card;
  });
  appointmentsList.replaceChildren(...cards);
}

function setBusy(isBusy) {
  payButton.disabled = isBusy;
  demoButton.disabled = isBusy;
  payButton.setAttribute('aria-busy', String(isBusy));
}

document.querySelector('#booking-form').addEventListener('submit', (event) => {
  event.preventDefault();
  setPaymentError('');
  const details = getBookingDetails();
  if (!details) return;

  if (!/^pk_test_[A-Za-z0-9]+$/.test(PAYSTACK_PUBLIC_KEY)) {
    setPaymentError('Paystack test key is not configured. Use the demo payment button to preview a booking, or add your pk_test_ key in script.js.');
    return;
  }

  if (!window.PaystackPop) {
    setPaymentError('Paystack checkout could not load. Check your connection or use the demo payment button.');
    return;
  }

  setBusy(true);
  try {
    const handler = window.PaystackPop.setup({
      key: PAYSTACK_PUBLIC_KEY,
      email: details.email,
      amount: DEPOSIT_KES * 100,
      currency: 'KES',
      ref: createReference(),
      metadata: {
        custom_fields: [
          { display_name: 'Patient Name', variable_name: 'patient_name', value: details.name },
          { display_name: 'Phone Number', variable_name: 'phone_number', value: details.phone },
          { display_name: 'Service', variable_name: 'service', value: details.service },
          { display_name: 'Preferred Date', variable_name: 'appointment_date', value: details.date },
          { display_name: 'Preferred Time', variable_name: 'appointment_time', value: details.time }
        ]
      },
      callback: (response) => {
        setBusy(false);
        saveBooking(details, `Paystack (${response.reference})`);
      },
      onClose: () => setBusy(false)
    });
    handler.openIframe();
  } catch (error) {
    setBusy(false);
    console.error('Unable to start Paystack checkout.', error);
    setPaymentError('Paystack checkout could not be started. Please try again or use the demo payment button.');
  }
});

demoButton.addEventListener('click', () => {
  setPaymentError('');
  const details = getBookingDetails();
  if (!details) return;
  saveBooking(details, 'Demo payment (not charged)');
});

document.querySelector('#book-another').addEventListener('click', () => {
  form.reset();
  dateInput.min = localDateInputValue(new Date());
  receipt.hidden = true;
  form.hidden = false;
  setPaymentError('');
  document.querySelector('#patient-name').focus();
});

renderBookings();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
    .catch((error) => console.error('Unable to register the AfyaCare service worker.', error));
}
