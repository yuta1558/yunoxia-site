// The link preview of a CMS post: when its own picture is the share card (og:image), and with which tags.
// A picture that is no card leaves the post with the Log's card, which the shell (/log/) carries.

import { sizeFromKey } from './imagesize.js';

// Clients draw a large preview at 1200 x 630 (1.91:1): a narrower picture is shown small or blown up, a
// taller or wider one loses its edges. 1.45 lets a 3:2 photo in, 2.1 a 2:1 one.
const MIN_WIDTH = 1200;
const MIN_RATIO = 1.45;
const MAX_RATIO = 2.1;

// By the extension of the key, which api/upload.js takes from the checked type
const TYPES = { jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' };

/**
 * All og:image tags of a post whose picture is its card, or null when the post shares the Log's card.
 * The size is read from the key; a key without one is no card. There is no og:image:alt: nothing says
 * what the picture shows.
 */
export function pictureCard(featuredImage, origin) {
  const size = featuredImage ? sizeFromKey(featuredImage) : null;
  if (!size || size.width < MIN_WIDTH) return null;
  const ratio = size.width / size.height;
  if (ratio < MIN_RATIO || ratio > MAX_RATIO) return null;
  return {
    'og:image': new URL(featuredImage, origin).href,
    'og:image:width': String(size.width),
    'og:image:height': String(size.height),
    'og:image:type': TYPES[/\.(\w+)$/.exec(featuredImage)[1]],
  };
}

/**
 * HTMLRewriter handler for every og:image tag of the shell (`meta[property^="og:image"]`): they change
 * together or not at all. One the card does not name goes, so the alt text or type of the Log's card can
 * never stand beside another picture.
 */
export const cardTags = (card) =>
  card
    ? {
        element(el) {
          const value = card[el.getAttribute('property')];
          if (value) el.setAttribute('content', value);
          else el.remove();
        },
      }
    : {};
