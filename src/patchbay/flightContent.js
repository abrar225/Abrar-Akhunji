export const flightSections = [
  ['capabilities', 'Capabilities'],
  ['process', 'Process'],
  ['engagements', 'Engagements'],
  ['coverage', 'Coverage'],
  ['questions', 'Questions'],
];

export const flightCopy = {
  coverage: 'Based in Ahmedabad. I work on-site with teams across Gujarat and travel for focused delivery in Bangalore, with remote collaboration everywhere else.',
  timezone: 'Time zone: IST (UTC+5:30) · English, Hindi, Gujarati',
  landingKicker: 'Have a problem worth building around?',
  landingTitle: 'Tell me what you are trying to ship.',
  landingCopy: 'Send the problem, the team and the timeline.',
};

export const enquiryHref = email => `mailto:${email}?subject=Project%20enquiry`;
export const engagementHref = title => `/contact/?topic=${encodeURIComponent(title.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''))}`;
export function flightHeadline(headline) {
  return headline.split(/(?<=full-stack) |(?<=engineering, built) /);
}

export const planeMarkup = `
  <path class="flight-plane-fold" d="m52 54-9 32 17-14 6-13Z"/>
  <path class="flight-plane-paper" d="M4 38 124 5 70 104 53 57Z"/>
  <path class="flight-plane-seam" d="M53 57 124 5M53 57 43 89l18-15"/>
`;

export const flightLaunchPath = 'M-70 505 C 37 482 66 389 124 340 S 294 272 342 167';
export const flightMapMarkup = `
  <path class="flight-map-line" pathLength="1" d="M260 182 363 100"/>
  <path class="flight-map-dashes" d="M260 182 Q280 291 495 280"/>
  <path class="flight-map-dots" d="M260 182 C455 55 652 55 888 151"/>
  <g class="flight-map-node" data-place="Ahmedabad">
    <circle cx="260" cy="182" r="21"/>
    <text x="145" y="239">Ahmedabad</text>
  </g>
  <g class="flight-map-node" data-place="Gandhinagar">
    <circle cx="363" cy="100" r="12"/>
    <text x="383" y="87">Gandhinagar</text>
  </g>
  <g class="flight-map-node" data-place="Bangalore">
    <circle cx="495" cy="280" r="14"/>
    <text x="516" y="290">Bangalore</text>
  </g>
  <g class="flight-map-node" data-place="Remote">
    <image href="/assets/v5/sky/cloud-puff.webp" x="812" y="101" width="172" height="101"/>
    <text x="844" y="228">Remote</text>
  </g>
`;

export const processWaypointY = [94, 44, 114, 64];
// Horizontal control points keep the tangent level as the plane reaches each stop.
export function horizontalProcessPath(waypoints, width) {
  if (!waypoints.length) return '';
  const first = waypoints[0];
  const last = waypoints.at(-1);
  const middle = waypoints.slice(1).map(({ x, y }, index) => {
    const before = waypoints[index];
    const between = (before.x + x) / 2;
    return `C${between} ${before.y} ${between} ${y} ${x} ${y}`;
  }).join(' ');
  return `M0 154 C${first.x * .58} 154 ${first.x * .6} ${first.y} ${first.x} ${first.y} ${middle} C${last.x + (width - last.x) * .6} ${last.y} ${width - 37} 34 ${width} 24`;
}

export function staticProcessGeometry(count) {
  const width = 1280;
  const gap = 24;
  const column = (width - (count - 1) * gap) / count;
  const waypoints = Array.from({ length: count }, (_, index) => ({
    x: column / 2 + index * (column + gap),
    y: processWaypointY[index % processWaypointY.length],
  }));
  const last = waypoints.at(-1);
  return {
    path: horizontalProcessPath(waypoints, width),
    plane: last && `translate(${last.x} ${last.y}) rotate(38) scale(.67) translate(-62 -53)`,
  };
}
