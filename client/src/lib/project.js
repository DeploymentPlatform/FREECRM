// Public home of the project. Used for "request an industry" and "report a problem" links.
export const PROJECT_URL = 'https://github.com/DeploymentPlatform/FREECRM';

export function templateRequestUrl(industry = '') {
  const params = new URLSearchParams({ template: 'template-request.yml' });
  if (industry) params.set('title', `[Template] ${industry}`);
  return `${PROJECT_URL}/issues/new?${params}`;
}
