// Transactional email over HTTPS; configuration remains in environment variables.
const validEmail = value => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(value || ''));
export function mailProviderReady(env = process.env) {
 const provider = (env.MAIL_PROVIDER || 'resend').toLowerCase();
 if (provider === 'brevo') return !!env.BREVO_API_KEY && validEmail(env.BREVO_SENDER_EMAIL);
 if (provider === 'resend') return !!env.RESEND_API_KEY && !!env.MAIL_FROM;
 return false;
}
export async function sendMail(to, subject, text, env = process.env, transport = fetch) {
 const provider = (env.MAIL_PROVIDER || 'resend').toLowerCase();
 if (!mailProviderReady(env) || !validEmail(to)) return false;
 const request = provider === 'brevo' ? {
  url: 'https://api.brevo.com/v3/smtp/email',
  headers: {'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', 'Accept': 'application/json'},
  body: {sender: {name: 'Chatcord', email: env.BREVO_SENDER_EMAIL}, to: [{email: to}], subject, textContent: text}
 } : {
  url: 'https://api.resend.com/emails',
  headers: {'Authorization': 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json'},
  body: {from: env.MAIL_FROM, to: [to], subject, text}
 };
 try {
  const response = await transport(request.url, {method: 'POST', headers: request.headers, body: JSON.stringify(request.body), signal: AbortSignal.timeout(10000)});
  if (!response.ok) console.warn('MAIL_DELIVERY_FAILED provider=' + provider + ' status=' + response.status);
  return response.ok;
 } catch {
  console.warn('MAIL_DELIVERY_UNAVAILABLE provider=' + provider);
  return false;
 }
}
