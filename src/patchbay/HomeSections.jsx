import HomeAbout from './HomeAbout';
import HomeWriting from './HomeWriting';

export default function HomeSections({ motion }) {
  return <>
    <HomeWriting motion={motion} />
    <HomeAbout animated={motion} />
  </>;
}
