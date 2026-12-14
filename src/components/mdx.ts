import ArchiveSponsorSection from "@/components/archive-sponsor-section.astro";
import ArchiveSponsorShowcase from "@/components/archive-sponsor-showcase.astro";
import MdxLink from "@/components/mdx-link.astro";
import SubscribeCta from "@/components/subscribe-cta.astro";
import SubscribeSection from "@/components/subscribe-section.astro";

export const mdxComponents = {
  ArchiveSponsorSection,
  ArchiveSponsorShowcase,
  SubscribeCta,
  SubscribeSection,
  a: MdxLink,
};
