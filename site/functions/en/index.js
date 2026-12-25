// GET /en/ — the English top page; Log posts are Japanese, so their links carry hreflang="ja".

import { headOf } from '../_lib/http.js';
import { withCmsPosts } from '../_lib/logs.js';

export const onRequestGet = (context) => withCmsPosts(context, { selector: 'ul.logs', max: 3, hreflang: 'ja' });
export const onRequestHead = headOf(onRequestGet);
