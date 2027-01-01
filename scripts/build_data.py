#!/usr/bin/env python3
"""Build data/lessons.json for the שולחן ברור site.

Sources:
  * Podcast RSS (Spotify for Creators / anchor.fm) - audio for every lesson.
  * data/youtube.json - known YouTube videos (seeded once, then kept up to
    date from the channel's public RSS feed, which lists the newest ~15).

Run:  python3 scripts/build_data.py            (fetch feeds, write files)
      python3 scripts/build_data.py --offline  (skip network, use cached feeds)
"""
import json
import time
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
PODCAST_RSS = "https://anchor.fm/s/11b180260/podcast/rss"
YOUTUBE_CHANNEL_ID = "UCBBsPvriE4E1w8GIpulx6mw"
YOUTUBE_RSS = f"https://www.youtube.com/feeds/videos.xml?channel_id={YOUTUBE_CHANNEL_ID}"

PARTS = {
    "oc": {"name": "אורח חיים", "total": 697},
    "yd": {"name": "יורה דעה", "total": 403},
    "eh": {"name": "אבן העזר", "total": 178},
    "hm": {"name": "חושן משפט", "total": 427},
}
PART_ORDER = ["oc", "yd", "eh", "hm"]

# Topic words in an episode title that tell which part it belongs to.
# Anything not listed is treated as אורח חיים. Add new topics here when the
# rav starts a new section (e.g. a new יורה דעה topic).
TOPIC_PART = {
    "חושן משפט": "hm",
    "יורה דעה": "yd",
    "אבן העזר": "eh",
    # יורה דעה topics
    "שחיטה": "yd", "טריפות": "yd", "בשר בחלב": "yd", "תערובות": "yd",
    "מליחה": "yd", "איסור והיתר": "yd", "יין נסך": "yd", "בישול עכו": "yd",
    "הכשר כלים": "yd", "טבילת כלים": "yd", "עבודה זרה": "yd", "ריבית": "yd",
    "נדרים": "yd", "כיבוד אב": "yd", "תלמוד תורה": "yd", "צדקה": "yd",
    "גרים": "yd", "ספר תורה": "yd", "מזוזה": "yd", "שילוח הקן": "yd",
    "כלאים": "yd", "שעטנז": "yd", "פדיון בכור": "yd", "ביקור חולים": "yd",
    "אבלות": "yd", "נדה": "yd", "מקוואות": "yd",
    # אבן העזר topics
    "קידושין": "eh", "כתובות": "eh", "גיטין": "eh", "יבום": "eh", "חליצה": "eh",
}

# Sections of חושן משפט by siman (from Sefaria's index of the Shulchan Arukh).
# Used when an episode title gives only the part name ("חושן משפט, סימן עא").
HM_SECTIONS = [
    (1, 27, "דיינים"), (28, 38, "עדות"), (39, 74, "הלואה"), (75, 106, "טוען ונטען"),
    (107, 110, "גביית חוב מהיתומים"), (111, 116, "גביית חוב מנכסים משועבדים"),
    (117, 120, "אפותיקי"), (121, 121, "העושה שליח לגבות חובו"), (122, 128, "הרשאה"),
    (129, 152, "ערב"), (153, 156, "נזקי שכנים"), (157, 170, "שותפים בקרקע"),
    (171, 175, "חלוקת שותפות ומצרנות"), (176, 181, "שותפים"), (182, 226, "שלוחין"),
    (227, 240, "אונאה ומקח טעות"), (241, 249, "מתנה"), (250, 258, "מתנת שכיב מרע"),
    (259, 271, "אבידה ומציאה"), (272, 272, "פריקה וטעינה"), (273, 275, "הפקר ונכסי הגר"),
    (276, 289, "נחלות"), (290, 290, "אפוטרופוס"), (291, 302, "פקדון"), (303, 305, "שומר שכר"),
    (306, 306, "אומנים"), (307, 319, "שוכר"), (320, 330, "חכירות וקבלנות"),
    (331, 347, "שכירות פועלים"), (348, 358, "גניבה"), (359, 377, "גזילה"), (378, 387, "נזיקין"),
    (388, 388, "מאבד ממון חבירו ומוסר"), (389, 419, "נזקי ממון"), (420, 427, "חובל בחבירו"),
]
PART_SECTIONS = {"hm": HM_SECTIONS}


def section_for(part, siman):
    for lo, hi, name in PART_SECTIONS.get(part, []):
        if lo <= siman <= hi:
            return name
    return None


HEB = {"א": 1, "ב": 2, "ג": 3, "ד": 4, "ה": 5, "ו": 6, "ז": 7, "ח": 8, "ט": 9,
       "י": 10, "כ": 20, "ך": 20, "ל": 30, "מ": 40, "ם": 40, "נ": 50, "ן": 50,
       "ס": 60, "ע": 70, "פ": 80, "ף": 80, "צ": 90, "ץ": 90, "ק": 100,
       "ר": 200, "ש": 300, "ת": 400}
NON_NUMERAL_WORDS = {"סימן", "סימנים", "אמצע", "מאמצע", "באמצע", "עד", "הסוף",
                     "המשך", "חלק"}


def heb_to_int(word):
    word = re.sub(r"[\"'״׳]", "", word)
    if not word or any(ch not in HEB for ch in word):
        return None
    return sum(HEB[ch] for ch in word)


def to_heb(n):
    """Integer -> Hebrew numeral (no geresh), with טו/טז convention."""
    out = ""
    for value, letter in ((400, "ת"), (300, "ש"), (200, "ר"), (100, "ק")):
        while n >= value:
            out += letter
            n -= value
    if n == 15:
        return out + "טו"
    if n == 16:
        return out + "טז"
    for value, letter in ((90, "צ"), (80, "פ"), (70, "ע"), (60, "ס"), (50, "נ"),
                          (40, "מ"), (30, "ל"), (20, "כ"), (10, "י")):
        if n >= value:
            out += letter
            n -= value
            break
    for value, letter in ((9, "ט"), (8, "ח"), (7, "ז"), (6, "ו"), (5, "ה"),
                          (4, "ד"), (3, "ג"), (2, "ב"), (1, "א")):
        if n >= value:
            out += letter
            break
    return out


def parse_range(text):
    """Return (from, to) simanim found in a range text, or (None, None)."""
    text = re.sub(r"\(.*?\)", " ", text)
    tokens = [t.strip() for t in re.split(r"[\s\-–־,]+", text) if t.strip()]
    nums = []
    for i, tok in enumerate(tokens):
        # "עד" is the word "until" only between two simanim; alone it is siman 74
        if tok == "עד" and not (nums and i + 1 < len(tokens)):
            nums.append(74)
            continue
        if tok in NON_NUMERAL_WORDS:
            continue
        for prefix in ("מ", "ב"):
            # "מאמצע", "באמצע" already filtered; strip a stray prefix only if
            # the rest is a word we ignore.
            if tok.startswith(prefix) and tok[1:] in NON_NUMERAL_WORDS:
                tok = ""
        if not tok:
            continue
        val = heb_to_int(tok)
        if val:
            nums.append(val)
    if not nums:
        return None, None
    return nums[0], nums[-1]


def detect_part(title):
    for word, part in TOPIC_PART.items():
        if word in title:
            return part
    return "oc"


def hms_to_seconds(s):
    parts = [int(p) for p in s.strip().split(":") if p.strip().isdigit()]
    secs = 0
    for p in parts:
        secs = secs * 60 + p
    return secs


def fetch(url, cache_name, offline):
    cache = DATA / "cache" / cache_name
    if not offline:
        req = urllib.request.Request(url, headers={"User-Agent": "shulchan-barur-site/1.0"})
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read()
        cache.parent.mkdir(parents=True, exist_ok=True)
        cache.write_bytes(body)
        return body
    return cache.read_bytes() if cache.exists() else None


# ---------------------------------------------------------------- podcast
def parse_podcast(xml_bytes):
    ns = {"itunes": "http://www.itunes.com/dtds/podcast-1.0.dtd"}
    root = ET.fromstring(xml_bytes)
    episodes = []
    for item in root.iter("item"):
        title = (item.findtext("title") or "").strip()
        m = re.match(r"פרק\s+(\d+)\s*:\s*(.+)", title)
        num = int(m.group(1)) if m else None
        rest = m.group(2) if m else title
        # "<topic>, סימן/סימנים <range>"
        m2 = re.search(r"סימ(?:ן|נים)\s", rest)
        if m2:
            topic = rest[:m2.start()].rstrip(" ,")
            range_text = rest[m2.end():].strip()
        else:
            topic, range_text = rest, ""
        frm, to = parse_range(range_text)
        if frm is None:
            continue
        if to < frm:
            frm, to = to, frm
        piece = re.search(r"\(חלק\s*(\d+)\)", rest)
        enclosure = item.find("enclosure")
        pub = item.findtext("pubDate")
        episodes.append({
            "ep": num,
            "title": title,
            "topic": topic,
            "label": range_text,
            "part": detect_part(rest),
            "from": frm,
            "to": to,
            "piece": int(piece.group(1)) if piece else None,
            "cont": "המשך" in range_text,
            "audio": enclosure.get("url") if enclosure is not None else None,
            "guid": (item.findtext("guid") or "").strip() or None,  # stays the same when the audio file is replaced
            "link": (item.findtext("link") or "").strip() or None,  # episode page, redirects to the Spotify episode
            "dur": hms_to_seconds(item.findtext("itunes:duration", default="0", namespaces=ns)),
            "date": parsedate_to_datetime(pub).isoformat() if pub else None,
        })
    return episodes


# ---------------------------------------------------------------- youtube
def parse_youtube_title(title):
    """'... | סימן תרצא - תרצז המשך' -> (from, to, is_continuation)."""
    t = title.split("|")[-1]
    cont = "המשך" in t
    frm, to = parse_range(t.replace("סימן", " "))
    return frm, to, cont


def merge_youtube_rss(videos, xml_bytes):
    ns = {"a": "http://www.w3.org/2005/Atom",
          "yt": "http://www.youtube.com/xml/schemas/2015"}
    root = ET.fromstring(xml_bytes)
    known = {v["id"] for v in videos}
    added = 0
    for entry in root.findall("a:entry", ns):
        vid = entry.findtext("yt:videoId", namespaces=ns)
        title = entry.findtext("a:title", namespaces=ns) or ""
        if not vid or vid in known:
            continue
        frm, to, cont = parse_youtube_title(title)
        if frm is None:
            continue
        videos.insert(0, {"id": vid, "title": title.split("|")[-1].strip(),
                          "dur": None, "from": min(frm, to), "to": max(frm, to),
                          "cont": cont, "part": detect_part(title),
                          "date": entry.findtext("a:published", namespaces=ns)})
        added += 1
    return added


# ---------------------------------------------------------------- build
def build(episodes, videos, settings=None):
    settings = settings or {}
    lessons = []
    by_key = {}
    for ep in episodes:
        if ep["cont"]:
            continue
        lid = f'{ep["part"]}-{ep["from"]}-{ep["to"]}'
        if ep["piece"]:
            lid += f'-{ep["piece"]}'
        while lid in by_key:
            lid += "b"
        topic = ep["topic"].strip()
        part_name = PARTS[ep["part"]]["name"]
        if topic.startswith(part_name):  # "יורה דעה, שחיטה וטריפות" -> "שחיטה וטריפות"
            topic = topic[len(part_name):].strip(" ,")
        if not topic:  # title gave only the part name
            topic = section_for(ep["part"], ep["from"]) or part_name
        lesson = {
            "id": lid, "part": ep["part"], "from": ep["from"], "to": ep["to"],
            "piece": ep["piece"], "topic": topic, "label": ep["label"],
            "ep": ep["ep"], "date": ep["date"], "link": ep.get("link"),
            "audio": [{"url": ep["audio"], "dur": ep["dur"]}] if ep["audio"] else [],
            "video": [], "extra": [], "companion": [],
        }
        by_key[lid] = lesson
        lessons.append(lesson)
    # podcast continuation episodes -> extra audio on the matching lesson
    for ep in episodes:
        if ep["cont"]:
            key = f'{ep["part"]}-{ep["from"]}-{ep["to"]}'
            if key in by_key and ep["audio"]:
                by_key[key]["audio"].append({"url": ep["audio"], "dur": ep["dur"]})
    # Recordings uploaded out of study order: settings "audio_order" gives the episode numbers of a
    # lesson in the order they should be played. Episodes not listed stay after them.
    for lid, order in (settings.get("audio_order") or {}).items():
        if lid in by_key:
            part = by_key[lid]["part"]
            rank = {e["audio"]: order.index(e["ep"]) for e in episodes if e["part"] == part and e["ep"] in order}
            by_key[lid]["audio"].sort(key=lambda a: rank.get(a["url"], len(order)))

    # Companion videos (role "companion"): an intro / illustration shown permanently next to the
    # lesson's audio, not instead of it. Attached by podcast episode number ("ep") or by range.
    companions = [v for v in videos if v.get("role") == "companion"]
    videos = [v for v in videos if v.get("role") != "companion"]
    for v in companions:
        part = v.get("part", "oc")
        target = next((l for l in lessons if v.get("ep") is not None and l["ep"] == v["ep"] and l["part"] == part), None) \
            or by_key.get(f'{part}-{v.get("from")}-{v.get("to")}')
        if target:
            target["companion"].append({"yt": v["id"], "title": v.get("title") or "", "dur": v.get("dur")})
        else:
            print(f'companion video {v["id"]}: no matching lesson')

    # YouTube: attach to lesson with same range, else create a video-only lesson
    for v in sorted(videos, key=lambda x: x.get("cont", False)):
        key = f'{v.get("part", "oc")}-{v["from"]}-{v["to"]}'
        target = by_key.get(key)
        item = {"yt": v["id"], "dur": v.get("dur")}
        if target:
            (target["extra"] if (v.get("cont") or target["video"]) else target["video"]).append(item)
        elif not v.get("cont"):
            lesson = {"id": key, "part": v.get("part", "oc"), "from": v["from"], "to": v["to"],
                      "piece": None, "topic": "", "label": f'{to_heb(v["from"])}-{to_heb(v["to"])}'
                      if v["from"] != v["to"] else to_heb(v["from"]),
                      "ep": None, "date": v.get("date"), "audio": [], "video": [item], "extra": [],
                      "companion": []}
            by_key[key] = lesson
            lessons.append(lesson)
    for v in videos:  # continuations whose main lesson was created above
        if v.get("cont"):
            key = f'{v.get("part", "oc")}-{v["from"]}-{v["to"]}'
            target = by_key.get(key)
            item = {"yt": v["id"], "dur": v.get("dur")}
            if target and item not in target["extra"]:
                target["extra"].append(item)

    lessons.sort(key=lambda l: (PART_ORDER.index(l["part"]), l["from"], l["piece"] or 0, l["to"]))

    # progress: union of covered simanim per part
    progress = {}
    for p in PART_ORDER:
        covered = set()
        for l in lessons:
            if l["part"] == p:
                covered.update(range(l["from"], min(l["to"], PARTS[p]["total"]) + 1))
        progress[p] = {"name": PARTS[p]["name"], "total": PARTS[p]["total"], "learned": len(covered)}

    # "השיעור החדש": the furthest lesson in the part currently being learned
    # (data/settings.json -> current_part). Upload dates are not reliable,
    # because older lessons are sometimes uploaded in bulk.
    latest_id = None
    current = settings.get("current_part")
    in_part = [l for l in lessons if l["part"] == current]
    if in_part:
        latest_id = max(in_part, key=lambda l: (l["to"], l["from"], l["piece"] or 0))["id"]
    else:
        newest = max((e for e in episodes if e["date"] and not e["cont"]),
                     key=lambda e: (e["date"], e["ep"] or 0), default=None)
        if newest:
            latest_id = f'{newest["part"]}-{newest["from"]}-{newest["to"]}' + (f'-{newest["piece"]}' if newest["piece"] else "")
    return {"parts": progress, "latest": latest_id, "current_part": current, "lessons": lessons}


def main():
    offline = "--offline" in sys.argv
    yt_path = DATA / "youtube.json"
    videos = json.loads(yt_path.read_text(encoding="utf-8"))

    try:
        yt_xml = fetch(YOUTUBE_RSS, "youtube.xml", offline)
        if yt_xml:
            added = merge_youtube_rss(videos, yt_xml)
            if added:
                yt_path.write_text(json.dumps(videos, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"youtube: {added} new video(s)")
    except Exception as exc:  # keep building with what we have
        print(f"youtube feed skipped: {exc}")

    pod_xml = fetch(f"{PODCAST_RSS}?t={int(time.time())}", "podcast.xml", offline)  # bypass stale CDN copies
    fresh = parse_podcast(pod_xml) if pod_xml else []
    # An episode re-uploaded with a fixed audio file appears twice (same title) until the old one is
    # deleted. Keep only the newest upload, judged by the upload date in the audio file's path.
    def upload_key(e):
        m = re.search(r"staging%2F(\d+)-(\d+)-(\d+)|staging/(\d+)-(\d+)-(\d+)", e.get("audio") or "")
        return tuple(int(g) for g in m.groups() if g) if m else (0,)
    newest = {}
    for e in fresh:
        k = e["title"]
        if k not in newest or upload_key(e) > upload_key(newest[k]):
            newest[k] = e
    fresh = [e for e in fresh if newest[e["title"]] is e]
    # Keep every episode ever seen (feeds may drop old items), keyed by title.
    pod_path = DATA / "podcast.json"
    saved = json.loads(pod_path.read_text(encoding="utf-8")) if pod_path.exists() else []
    # Match each feed episode to a saved one by its permanent guid, then by audio file, then by
    # title - so renaming an episode or replacing its audio file updates it instead of duplicating it.
    episodes_list = list(saved)
    def find(e):
        for field in ("guid", "audio", "title"):
            if e.get(field):
                for i, old in enumerate(episodes_list):
                    if old.get(field) == e[field]:
                        return i
        return None
    new_count, changed = 0, False
    for e in fresh:
        i = find(e)
        if i is None:
            episodes_list.append(e)
            new_count += 1
            changed = True
        elif episodes_list[i] != e:
            episodes_list[i] = e
            changed = True
    by_key = {id(e): e for e in episodes_list}
    episodes = sorted(by_key.values(), key=lambda e: (e["date"] or "", e["ep"] or 0), reverse=True)
    if not offline and (changed or not pod_path.exists()):
        pod_path.write_text(json.dumps(episodes, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"podcast: {len(fresh)} in feed, {new_count} new, {len(episodes)} total")

    settings_path = DATA / "settings.json"
    settings = json.loads(settings_path.read_text(encoding="utf-8")) if settings_path.exists() else {}
    data = build(episodes, videos, settings)
    print(f"latest: {data['latest']}")
    out = DATA / "lessons.json"
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"lessons: {len(data['lessons'])} -> {out}")
    for p in PART_ORDER:
        print(f"  {data['parts'][p]['name']}: {data['parts'][p]['learned']}/{data['parts'][p]['total']}")


if __name__ == "__main__":
    main()
