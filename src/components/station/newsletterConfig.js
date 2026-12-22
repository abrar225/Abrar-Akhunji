// Only enable the form on hosts with the PHP endpoint configured.
export function newsletterEndpoint(enabled) {
  return enabled === 'true' ? '/api/newsletter.php' : '';
}
