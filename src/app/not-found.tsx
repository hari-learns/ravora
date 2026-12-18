import Rebrand from '@/components/Rebrand';

/*
  The site is one page now. This becomes 404.html in the export, which is what
  GitHub Pages serves for every address that no longer exists, so /about,
  /contact and any other old link still land on the same message and the same
  way through to hexp.studio.
*/
export default function NotFound() {
  return <Rebrand />;
}
