# Third-party material

The [MIT licence](LICENSE) covers our own code. What comes from others keeps its own licence. Nothing here changes those terms.

**In the program**

| What | Where | Terms |
|---|---|---|
| Unicode character data, CLDR names and formats, ICU4X calendar data, the ICU word lists for Thai, Khmer and Burmese | `pkg/fonts/unidata.blood`, `pkg/unorm`, `pkg/engine/js/intl_data.blood`, `temporal_data.blood`, `date_names.blood`, `pkg/layout/thai_data.blood`, `sea_words_data.blood` | [Unicode License V3](UNICODE-LICENSE.txt); the word lists' own notices are in the same file |
| Built-in fallback font, a renamed subset of Liberation Sans | `pkg/fonts/fallback_data.blood` | [SIL Open Font License 1.1](pkg/fonts/OFL.txt) |
| Public Suffix List | `pkg/net/suffixes.blood` | [Mozilla Public License 2.0](https://mozilla.org/MPL/2.0/); that file stays under it |
| Blood's standard library and packages, and cryptography adapted from its TLS package | the compiled program, `pkg/webcrypto` | MIT, copyright 2026 Anomaly ([text](pkg/webcrypto/LICENSE)); [Blood's own third-party notices](packaging/blood-notices.md) |
| MinGW-w64 runtime | Windows executable | Public domain and ZPL-2.1 (notice below) |
| Elementary functions after Sun's fdlibm | `pkg/engine/js/num_math.blood` | Free to use, with the notice kept in the file |
| `pow` after Arm's optimized-routines | `pkg/engine/js/num_pow.blood` | MIT, copyright 2018 Arm Limited |
| Numeric tables of the AV1 specification | `pkg/avif` | [Notice of the Alliance for Open Media](pkg/avif/NOTICE) |
| WebGL names | `pkg/engine/web/webgl_names.blood` | Khronos Group, notice in the file |
| Encoding tables and named characters of the WHATWG standards | `pkg/html/encoding_tables.blood`, `entities_table.blood` | BSD 3-Clause, copyright WHATWG (Apple, Google, Mozilla, Microsoft) |
| Interface definitions of the web standards, from web-platform-tests | `tools/idl/*.idl` and the bindings generated from them | BSD 3-Clause, copyright web-platform-tests contributors; W3C and WHATWG specification terms |

The font code is ours. Its fitting and shaping rules follow the behaviour of FreeType and HarfBuzz.

**On the website and in the tests**

| What | Where | Terms |
|---|---|---|
| Doto, Rethink Sans, IBM Plex Mono | `apps/web/public/fonts` | SIL Open Font License 1.1, texts beside the fonts |
| A renamed subset of Lato | `tests/corpus/assets/web*` | [SIL Open Font License 1.1](tests/corpus/Lato-OFL.txt) |
| The globe in the banner, after Natural Earth | `docs/assets` | Public domain |

web-platform-tests, test262, html5lib-tests, the Playwright and Puppeteer suites, the framework sample apps and all npm packages are fetched when a test or build needs them. They aren't in this repository.

The Context.dev name, logo and pictures of its website (`apps/web/public/brand`, `docs/assets`) belong to Context.dev and aren't covered by the MIT licence. Product names of others belong to their owners.

## W3C Software and Document Notice and License

`pkg/layout/counter_sets.blood` includes material derived from
[Ready-made Counter Styles](https://www.w3.org/TR/2025/NOTE-predefined-counter-styles-20250307/).
Copyright © 2014-2025 World Wide Web Consortium.
[W3C Software and Document License](https://www.w3.org/copyright/software-license-2023/).
Symbol lists and marker descriptors converted from CSS into Blood tables.

License

By obtaining and/or copying this work, you (the licensee) agree that you have read,
understood, and will comply with the following terms and conditions.

Permission to copy, modify, and distribute this work, with or without modification, for any
purpose and without fee or royalty is hereby granted, provided that you include the following
on ALL copies of the work or portions thereof, including modifications:

The full text of this NOTICE in a location viewable to users of the redistributed or
derivative work.

Any pre-existing intellectual property disclaimers, notices, or terms and conditions. If none
exist, the W3C software and document short notice should be included.

Notice of any changes or modifications, through a copyright statement on the new code or
document such as "This software or document includes material copied from or derived from
[title and URI of the W3C document]. Copyright © [$year-of-document] World Wide Web
Consortium. https://www.w3.org/copyright/software-license-2023/"

Disclaimers

THIS WORK IS PROVIDED "AS IS," AND COPYRIGHT HOLDERS MAKE NO REPRESENTATIONS OR WARRANTIES,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO, WARRANTIES OF MERCHANTABILITY OR FITNESS FOR
ANY PARTICULAR PURPOSE OR THAT THE USE OF THE SOFTWARE OR DOCUMENT WILL NOT INFRINGE ANY THIRD
PARTY PATENTS, COPYRIGHTS, TRADEMARKS OR OTHER RIGHTS.

COPYRIGHT HOLDERS WILL NOT BE LIABLE FOR ANY DIRECT, INDIRECT, SPECIAL OR CONSEQUENTIAL
DAMAGES ARISING OUT OF ANY USE OF THE SOFTWARE OR DOCUMENT.

The name and trademarks of copyright holders may NOT be used in advertising or publicity
pertaining to the work without specific, written prior permission. Title to copyright in this
work will at all times remain with copyright holders.

## MinGW-w64 runtime (Windows)

Copyright: 2009-2016 the mingw-w64 project

License: ZPL-2.1

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions
are met:

   1. Redistributions in source code must retain the accompanying
      copyright notice, this list of conditions, and the following
      disclaimer.
   2. Redistributions in binary form must reproduce the accompanying
      copyright notice, this list of conditions, and the following
      disclaimer in the documentation and/or other materials provided
      with the distribution.
   3. Names of the copyright holders must not be used to endorse or
      promote products derived from this software without prior
      written permission from the copyright holders.
   4. The right to distribute this software or to use it for any
      purpose does not give you the right to use Servicemarks (sm) or
      Trademarks (tm) of the copyright holders.  Use of them is
      covered by separate agreement with the copyright holders.
   5. If any files are modified, you must cause the modified files to
      carry prominent notices stating that you changed the files and
      the date of any change.

Disclaimer

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS ``AS IS'' AND ANY
EXPRESSED OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR
PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDERS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR
BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE
OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE,
EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
