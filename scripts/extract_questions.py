#!/usr/bin/env python3
"""
Extract and verify all OOP multiple-choice questions from 'TracNghiem_OOP - 2025.docx'
into normalized 'questions.json' and generate an audit report.
"""

import hashlib
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

DOCX_PATH = Path(__file__).resolve().parent.parent / "TracNghiem_OOP - 2025.docx"
OUTPUT_JSON = Path(__file__).resolve().parent.parent / "questions.json"
REPORT_PATH = Path(__file__).resolve().parent.parent / "extraction_report.json"

NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}


def get_paragraph_text(p):
    """Extract paragraph text preserving tabs and explicit line breaks."""
    parts = []
    for elem in p.iter():
        tag = elem.tag.split("}")[-1]
        if tag == "t" and elem.text:
            parts.append(elem.text)
        elif tag == "tab":
            parts.append("    ")
        elif tag == "br":
            parts.append("\n")
    return "".join(parts)


def get_paragraph_indent_spaces(p):
    """Return approximate leading spaces from paragraph left indent for code readability."""
    ppr = p.find("w:pPr", NS)
    if ppr is None:
        return 0
    ind = ppr.find("w:ind", NS)
    if ind is None:
        return 0
    left = ind.attrib.get(f"{{{NS['w']}}}left")
    if left and left.isdigit():
        twips = int(left)
        # Typical base indent in this doc; only add extra spaces for deeper code indents
        if twips >= 720:
            return min((twips - 360) // 180, 16)
    return 0


def parse_docx(docx_path: Path):
    with zipfile.ZipFile(docx_path, "r") as z:
        root = ET.fromstring(z.read("word/document.xml"))

    body = root.find("w:body", NS)

    q_header_re = re.compile(r"^Câu\s*(?:số\s*)?(\d+)\s*[:.]?\s*(.*)$", re.IGNORECASE)
    chap_re = re.compile(r"^CHƯƠNG\s*(\d+)\s*(.*)$", re.IGNORECASE)
    opt_re = re.compile(r"^([A-D])\s*\.\s*(.*)$", re.DOTALL)

    # Phase 1: Split body into questions section and answers section
    in_answers = False
    current_chapter = 1
    current_q = None
    questions = []

    answer_chapter = None
    answers_map = {}  # (chapter, q_num) -> letter or None
    answer_anomalies = []

    for child in body:
        tag = child.tag.split("}")[-1]

        if tag == "p":
            raw_text = get_paragraph_text(child)
            stripped = raw_text.strip()

            if not stripped:
                continue

            if stripped.upper() == "ĐÁP ÁN":
                if current_q is not None:
                    questions.append(current_q)
                    current_q = None
                in_answers = True
                continue

            if in_answers:
                m_ch = chap_re.match(stripped)
                if m_ch:
                    answer_chapter = int(m_ch.group(1))
                continue

            # Ignore top title "NỘI DUNG"
            if stripped.upper() == "NỘI DUNG" and not questions and current_q is None:
                continue

            m_ch = chap_re.match(stripped)
            if m_ch:
                if current_q is not None:
                    questions.append(current_q)
                    current_q = None
                current_chapter = int(m_ch.group(1))
                continue

            m_q = q_header_re.match(stripped)
            if m_q:
                if current_q is not None:
                    questions.append(current_q)
                q_num = int(m_q.group(1))
                rest = m_q.group(2).strip()
                current_q = {
                    "chapter": current_chapter,
                    "chapter_question_number": q_num,
                    "prompt_lines": [rest] if rest else [],
                    "options": {},
                    "current_option": None,
                }
                continue

            if current_q is None:
                continue

            # Check if this paragraph starts an option A. / B. / C. / D.
            # Handle normal "A.", "B.", "C.", "D." plus two known DOCX typos:
            # - "D Hàm hủy..." (missing dot after D when A, B, C already exist)
            # - duplicate "C." after A, B, C already exist (intended as option D)
            m_opt = opt_re.match(stripped)
            if m_opt and m_opt.group(1) not in current_q["options"]:
                letter = m_opt.group(1)
                opt_text = m_opt.group(2).strip()
                current_q["options"][letter] = [opt_text]
                current_q["current_option"] = letter
            elif (
                m_opt
                and m_opt.group(1) == "C"
                and "C" in current_q["options"]
                and "D" not in current_q["options"]
                and all(k in current_q["options"] for k in ("A", "B", "C"))
            ):
                current_q["options"]["D"] = [m_opt.group(2).strip()]
                current_q["current_option"] = "D"
            elif (
                "D" not in current_q["options"]
                and all(k in current_q["options"] for k in ("A", "B", "C"))
                and re.match(r"^D\s+(.+)$", stripped)
            ):
                m_d = re.match(r"^D\s+(.+)$", stripped)
                current_q["options"]["D"] = [m_d.group(1).strip()]
                current_q["current_option"] = "D"
            else:
                # Continuation of either current option or question prompt/code
                if current_q["current_option"] is not None:
                    current_q["options"][current_q["current_option"]].append(stripped)
                else:
                    # Preserve code indentation if raw_text has leading spaces
                    line = raw_text.rstrip()
                    if not line.startswith(" ") and not line.startswith("\t"):
                        # Keep stripped unless it looks like code
                        line = stripped
                    current_q["prompt_lines"].append(line)

        elif tag == "tbl" and in_answers and answer_chapter is not None:
            for tr in child.findall("w:tr", NS):
                for tc in tr.findall("w:tc", NS):
                    cell_text = get_paragraph_text(tc).strip()
                    if not cell_text:
                        continue
                    m_ans = re.match(r"^(\d+)\s*\.\s*([A-Da-d])?$", cell_text)
                    if m_ans:
                        q_num = int(m_ans.group(1))
                        letter = m_ans.group(2).upper() if m_ans.group(2) else None
                        answers_map[(answer_chapter, q_num)] = letter
                        if letter is None:
                            answer_anomalies.append(
                                {
                                    "chapter": answer_chapter,
                                    "chapter_question_number": q_num,
                                    "raw_cell": cell_text,
                                    "reason": "Blank answer in DOCX answer key table",
                                }
                            )
                    else:
                        answer_anomalies.append(
                            {
                                "chapter": answer_chapter,
                                "raw_cell": cell_text,
                                "reason": "Unrecognized answer cell format",
                            }
                        )

    if current_q is not None:
        questions.append(current_q)

    # Phase 2: Normalize questions and match with answers
    normalized = []
    missing_options = []
    missing_answers = []
    duplicate_map = {}

    for idx, q in enumerate(questions, start=1):
        ch = q["chapter"]
        ch_num = q["chapter_question_number"]
        content = "\n".join(q["prompt_lines"]).strip()

        options_list = []
        for label in ["A", "B", "C", "D"]:
            if label in q["options"]:
                opt_val = "\n".join(q["options"][label]).strip()
                options_list.append({"label": label, "content": opt_val})

        if len(options_list) != 4 or any(not o["content"] for o in options_list):
            missing_options.append(
                {
                    "id": idx,
                    "chapter": ch,
                    "chapter_question_number": ch_num,
                    "found_labels": [o["label"] for o in options_list],
                }
            )

        correct = answers_map.get((ch, ch_num))
        needs_review = correct is None
        if needs_review:
            missing_answers.append(
                {
                    "id": idx,
                    "chapter": ch,
                    "chapter_question_number": ch_num,
                    "content_preview": content[:120],
                }
            )

        # Duplicate detection by normalized content + options
        sig_str = re.sub(r"\s+", " ", content.lower()) + "||" + "||".join(
            re.sub(r"\s+", " ", o["content"].lower()) for o in options_list
        )
        sig_hash = hashlib.md5(sig_str.encode("utf-8")).hexdigest()
        duplicate_map.setdefault(sig_hash, []).append(
            {"id": idx, "chapter": ch, "chapter_question_number": ch_num}
        )

        # Detect if question contains code
        code_indicators = [
            "class ",
            "public ",
            "private ",
            "protected ",
            "void ",
            "static ",
            "int ",
            "String ",
            "System.out",
            "cout",
            "#include",
            "namespace ",
            "interface ",
            "extends ",
            "implements ",
        ]
        has_code = any(tok in content for tok in code_indicators) and ("\n" in content)

        normalized.append(
            {
                "id": idx,
                "order_index": idx,
                "chapter": ch,
                "chapter_title": f"Chương {ch}",
                "chapter_question_number": ch_num,
                "content": content,
                "has_code": has_code,
                "options": options_list,
                "correct_answer": correct,
                "needs_manual_review": needs_review,
                "explanation": None,
            }
        )

    duplicates = [group for group in duplicate_map.values() if len(group) > 1]

    # Check if any answer key entry had no matching question
    question_keys = {(q["chapter"], q["chapter_question_number"]) for q in normalized}
    orphan_answers = [
        {"chapter": k[0], "chapter_question_number": k[1], "answer": v}
        for k, v in answers_map.items()
        if k not in question_keys
    ]

    chapter_counts = {}
    for q in normalized:
        ch_key = f"Chương {q['chapter']}"
        chapter_counts[ch_key] = chapter_counts.get(ch_key, 0) + 1

    report = {
        "source_file": docx_path.name,
        "total_questions_extracted": len(normalized),
        "total_answers_matched": sum(1 for q in normalized if q["correct_answer"] is not None),
        "total_needs_manual_review": len(missing_answers),
        "chapter_counts": chapter_counts,
        "questions_with_code": sum(1 for q in normalized if q["has_code"]),
        "missing_or_incomplete_options": missing_options,
        "missing_answers": missing_answers,
        "answer_table_anomalies": answer_anomalies,
        "orphan_answers": orphan_answers,
        "exact_duplicate_groups": duplicates,
    }

    return normalized, report


def main():
    questions, report = parse_docx(DOCX_PATH)

    OUTPUT_JSON.write_text(
        json.dumps(
            {
                "metadata": {
                    "title": "TRẮC NGHIỆM LẬP TRÌNH HƯỚNG ĐỐI TƯỢNG OOP 2025",
                    "source": DOCX_PATH.name,
                    "total_questions": len(questions),
                    "verified_answers": report["total_answers_matched"],
                    "needs_manual_review": report["total_needs_manual_review"],
                    "chapters": report["chapter_counts"],
                },
                "questions": questions,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    REPORT_PATH.write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print("=== EXTRACTION REPORT ===")
    print(f"Total questions extracted : {report['total_questions_extracted']}")
    print(f"Verified answers matched  : {report['total_answers_matched']}")
    print(f"Needs manual review       : {report['total_needs_manual_review']}")
    print(f"Questions with code       : {report['questions_with_code']}")
    print(f"Chapter counts            : {report['chapter_counts']}")
    print(f"Missing/incomplete options: {len(report['missing_or_incomplete_options'])}")
    if report["missing_or_incomplete_options"]:
        for m in report["missing_or_incomplete_options"][:10]:
            print("  ", m)
    print(f"Missing answers           : {report['missing_answers']}")
    print(f"Orphan answers            : {len(report['orphan_answers'])}")
    print(f"Exact duplicate groups    : {len(report['exact_duplicate_groups'])}")
    for g in report["exact_duplicate_groups"]:
        print("  DUP:", g)


if __name__ == "__main__":
    main()
