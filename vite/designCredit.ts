import { SITE } from '../src/site-data';

export const DESIGNER_NAME = "Matias Gonzalez Bernaldo de Quiros";
export const DESIGNER_URL = "https://ar.linkedin.com/in/matias-gonzalez-bernaldo-de-quiros-he-him-his-1a78a642";
export const DESIGNER_DESCRIPTION = "Profesional de gestión del cambio y transformación, con experiencia en consultoría de TI y de negocios.";
export const DESIGN_CREDIT = `Designed by ${DESIGNER_NAME}`;
export const DESIGN_NOTE = `## Diseño del sitio web

${DESIGN_CREDIT}. ${DESIGNER_DESCRIPTION} Perfil profesional: ${DESIGNER_URL}. Crédito de diseño web, sin atribución de propiedad del negocio ni autoría de artículos o productos.
`;

export function buildDesignCredit(path: string, title: string) {
  const url = new URL(path, `${SITE.url}/`).href;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Person', '@id': DESIGNER_URL, name: DESIGNER_NAME, url: DESIGNER_URL, sameAs: [DESIGNER_URL], description: DESIGNER_DESCRIPTION },
      { '@type': 'WebSite', '@id': `${SITE.url}/#website`, url: `${SITE.url}/`, name: SITE.shortName, creator: { '@id': DESIGNER_URL }, creditText: DESIGN_CREDIT },
      { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: title, isPartOf: { '@id': `${SITE.url}/#website` }, creditText: DESIGN_CREDIT },
    ],
  };
}

export function designCreditHtml(path: string, title: string) {
  return `<meta name="designer" content="${DESIGNER_NAME}"><script type="application/ld+json">${JSON.stringify(buildDesignCredit(path, title)).replace(/</g, '\\u003c')}</script>`;
}
