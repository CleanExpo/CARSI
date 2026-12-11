import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { buildIndustryCourseListSchema } from './industry-course-list';
import { SchemaMarkup } from './shared';

type ItemList = {
  '@context'?: string;
  '@type': string;
  numberOfItems: number;
  itemListElement: { '@type': string; position: number; item: Record<string, unknown> }[];
};

const course = {
  slug: 'water-damage-restoration-fundamentals',
  title: 'Water Damage Restoration — Essentials',
  short_description: 'Respond to water losses with a documented drying plan.',
  price_aud: 99,
  is_free: false,
  thumbnail_url: 'https://res.cloudinary.com/carsi/image/upload/wdr.jpg',
};

describe('industry course list structured data', () => {
  it('returns nothing when the page has no courses to list', () => {
    expect(
      buildIndustryCourseListSchema({
        industryName: 'Mining Industry',
        siteUrl: 'https://carsi.com.au',
        courses: [],
      })
    ).toBeNull();
  });

  it('lists each course as a schema.org Course with the industry as its audience', () => {
    const schema = buildIndustryCourseListSchema({
      industryName: 'Mining Industry',
      siteUrl: 'https://carsi.com.au/',
      courses: [
        course,
        {
          ...course,
          slug: 'free-one',
          title: 'Free one',
          is_free: true,
          price_aud: 0,
          short_description: null,
          thumbnail_url: '/relative.png',
        },
      ],
    }) as ItemList;

    expect(schema['@context']).toBe('https://schema.org');
    expect(schema['@type']).toBe('ItemList');
    expect(schema.numberOfItems).toBe(2);
    const [first, second] = schema.itemListElement;
    expect(first).toMatchObject({ '@type': 'ListItem', position: 1 });
    expect(first.item).toMatchObject({
      '@type': 'Course',
      name: course.title,
      description: course.short_description,
      url: 'https://carsi.com.au/courses/water-damage-restoration-fundamentals',
      inLanguage: 'en-AU',
      provider: { '@type': 'Organization', name: 'CARSI' },
      offers: { '@type': 'Offer', price: '99.00', priceCurrency: 'AUD' },
      audience: { '@type': 'Audience', audienceType: 'Mining Industry' },
      image: course.thumbnail_url,
    });
    // A nested item carries no second @context.
    expect(first.item['@context']).toBeUndefined();
    // Missing description falls back to the title; a relative image is left out.
    expect(second.position).toBe(2);
    expect(second.item.description).toBe('Free one');
    expect(second.item.offers).toMatchObject({ price: '0', category: 'Free' });
    expect(second.item.image).toBeUndefined();
  });
});

describe('SchemaMarkup', () => {
  it('cannot be closed early by data containing </script>', () => {
    const html = renderToStaticMarkup(
      createElement(SchemaMarkup, { schema: { name: 'x</script><script>alert(1)</script>' } })
    );
    expect(html.match(/<\/script>/gi)?.length).toBe(1);
    const body = html.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, '');
    expect(JSON.parse(body)).toEqual({ name: 'x</script><script>alert(1)</script>' });
  });
});
