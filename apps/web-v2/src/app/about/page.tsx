import { metadataForPublicPath } from '@/lib/routes/public-page-adapter';
import { getAboutPageContent } from '@/lib/data/about-content';
import AboutExperience from '@/components/about/AboutExperience';
import { JsonLd, aboutPageSchema, breadcrumbSchema } from '@/components/seo/JsonLd';

const pathname = '/about';

export function generateMetadata() {
  return metadataForPublicPath(pathname);
}

export default async function AboutPage() {
  const content = await getAboutPageContent();

  return (
    <>
      <JsonLd
        data={[
          breadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'About Envint', path: '/about/' },
          ]),
          aboutPageSchema(),
        ]}
      />
      <AboutExperience content={content} />
    </>
  );
}
