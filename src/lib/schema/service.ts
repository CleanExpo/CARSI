import type { SchemaObject } from '@/lib/schema/shared';

/** A monthly subscription service with one public price. */
export function buildMonthlyServiceSchema(input: {
  name: string;
  description: string;
  url: string;
  priceCents: number;
  /** False while checkout is switched off: no offer is published for something nobody can buy. */
  available: boolean;
}): SchemaObject {
  const price = (input.priceCents / 100).toFixed(2);
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: input.name,
    description: input.description,
    url: input.url,
    areaServed: { '@type': 'Country', name: 'Australia' },
    provider: { '@id': 'https://carsi.com.au/#organization' },
    ...(input.available
      ? {
          offers: {
            '@type': 'Offer',
            url: input.url,
            price,
            priceCurrency: 'AUD',
            availability: 'https://schema.org/InStock',
            priceSpecification: {
              '@type': 'UnitPriceSpecification',
              price,
              priceCurrency: 'AUD',
              unitCode: 'MON',
              valueAddedTaxIncluded: true,
            },
          },
        }
      : {}),
  };
}
