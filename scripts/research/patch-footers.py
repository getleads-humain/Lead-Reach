#!/usr/bin/env python3
"""Post-process the manuscript docx for WPS/Office compatibility:
- patch footer PAGE fields with explicit \\* ROMAN / \\* arabic switches
- remove empty <w:pgNumType/> elements (cover section)
Section order is assumed: [cover, front-matter (roman), body (arabic)]."""
import re
import shutil
import sys
import zipfile

DOCX = "/home/z/my-project/docs/research/LeadReach_OAJDA_Manuscript.docx"
TMP = DOCX + ".tmp"

with zipfile.ZipFile(DOCX) as zin:
    names = zin.namelist()
    contents = {n: zin.read(n) for n in names}

docxml = contents["word/document.xml"].decode("utf-8")

# 1. Remove empty pgNumType (cover section)
docxml = re.sub(r"<w:pgNumType/>", "", docxml)
docxml = re.sub(r'<w:pgNumType\s*/>', "", docxml)

# 2. Map sectPr (in order) -> default footer rId
sect_footers = []
for sect in re.findall(r"<w:sectPr[^>]*>.*?</w:sectPr>", docxml, re.S):
    m = re.search(r'<w:footerReference[^>]*w:type="default"[^>]*r:id="([^"]+)"', sect)
    if not m:
        m = re.search(r'<w:footerReference[^>]*r:id="([^"]+)"[^>]*w:type="default"', sect)
    sect_footers.append(m.group(1) if m else None)
print("sectPr default footer rIds (in order):", sect_footers)

rels = contents["word/_rels/document.xml.rels"].decode("utf-8")
rid_target = dict(re.findall(r'<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"', rels))

def patch_footer(fname, fmt):
    xml = contents[fname].decode("utf-8")
    before = xml
    xml = re.sub(r"(<w:instrText[^>]*>)\s*PAGE\s*(</w:instrText>)",
                 lambda m: m.group(1) + " PAGE " + fmt + " " + m.group(2), xml)
    xml = re.sub(r'w:instr="\s*PAGE\s*"', 'w:instr=" PAGE ' + fmt + ' "', xml)
    contents[fname] = xml.encode("utf-8")
    print(("patched " if xml != before else "unchanged ") + fname + " -> PAGE " + fmt)

# Section 2 (index 1) = roman; section 3 (index 2) = arabic
if len(sect_footers) >= 3:
    for idx, fmt in [(1, "\\* ROMAN \\* MERGEFORMAT"), (2, "\\* arabic \\* MERGEFORMAT")]:
        rid = sect_footers[idx]
        if rid and rid in rid_target:
            target = rid_target[rid].lstrip("/")
            fname = "word/" + target if not target.startswith("word/") else target
            if fname in contents:
                patch_footer(fname, fmt)
        else:
            print("WARN: footer rId for section", idx + 1, "not resolved")

contents["word/document.xml"] = docxml.encode("utf-8")

with zipfile.ZipFile(TMP, "w", zipfile.ZIP_DEFLATED) as zout:
    for n in names:
        zout.writestr(n, contents[n])
shutil.move(TMP, DOCX)
print("OK footers patched:", DOCX)
