"""Build a small, dated Astoria topic feed, not a mirror of anyone's posts."""
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


FEEDS = [
    ("QNS", "https://qns.com/neighborhoods/astoria/feed/", "news"),
    ("Give Me Astoria", "https://givemeastoria.com/feed/", "news"),
    ("MTA Alerts · unofficial Bluesky", "https://bsky.app/profile/mtaalerts.bsky.social/rss", "social"),
    ("Mastodon · #Astoria", "https://mastodon.social/tags/astoria.rss", "social"),
]
TOPICS = {
    "transit": r"\b(subway|train|trains|trackwork|bus|transit)\b",
    "market": r"\b(market|festival|parade|street fair|block party|holiday|vintage)\b",
    "music": r"\b(music|concert|performance|movie|theater|theatre|film|art|show)\b",
    "food": r"\b(bakery|café|cafe|coffee|restaurant|pizza|bakeshop|kitchen|food)\b",
    "build": r"\b(permits?|construction|development|renovation|groundbreaking)\b",
    "park": r"\b(park|playground|waterfront|garden|cleanup)\b",
}
OMIT = re.compile(r"\b(police|kill\w*|arrest\w*|fire|gun\w*|crime|injur\w*|assault\w*|death|dead|crash\w*|shoot\w*|fatal\w*|missing|victim\w*|oregon|kast)\b")
NWS = "https://api.weather.gov/stations/KLGA/observations/latest"


def read(url):
    req = Request(url, headers={"User-Agent": "AstoriaRide/1.0 (https://github.com/NextierTech11105/astoria-ride)"})
    with urlopen(req, timeout=9) as response:
        data = response.read(2_000_001)
    if len(data) > 2_000_000:
        raise ValueError("Feed too large")
    return data


def topics(source, url, kind, xml, now):
    found = set()
    for item in ET.fromstring(xml).iter("item"):
        raw = item.findtext("pubDate")
        link = urlsplit(item.findtext("link") or "")
        if not raw or link.scheme != "https" or link.netloc != urlsplit(url).netloc:
            continue
        # One malformed or zone-less date skips that item, not the whole source.
        try:
            date = parsedate_to_datetime(raw)
        except (TypeError, ValueError):
            continue
        if date.tzinfo is None:
            date = date.replace(tzinfo=timezone.utc)
        if not timedelta() <= now - date <= timedelta(days=7 if kind == "social" else 14):
            continue
        field = "description" if kind == "social" else "title"
        text = re.sub(r"<[^>]+>", "", unescape(item.findtext(field) or "")).lower()
        if OMIT.search(text):
            continue
        if kind == "social" and not re.search(r"astoria|ditmars|queensboro plaza", text):
            continue
        if link.netloc == "mastodon.social" and not re.search(r"queens|nyc|ditmars|new york", text):
            continue
        topic = next((key for key, pattern in TOPICS.items() if re.search(pattern, text)), None)
        if not topic or topic in found:
            continue
        found.add(topic)
        # Link to the tag rather than publishing personal Mastodon identities.
        target = "https://mastodon.social/tags/astoria" if link.netloc == "mastodon.social" else f"https://{link.netloc}{link.path}"
        yield dict(source=source, kind=kind, topic=topic, date=date.isoformat(), url=target)
        if len(found) == 2:
            break


def weather(now):
    obs = json.loads(read(NWS))["properties"]
    age = now - datetime.fromisoformat(obs["timestamp"])
    if not timedelta() <= age <= timedelta(hours=4):
        raise ValueError("Stale weather observation")
    sky = obs["textDescription"].lower()
    condition = next((label for pattern, label in [
        ("snow|sleet", "Snow"), ("rain|drizzle|storm", "Rain"), ("fog|mist|haze", "Mist"),
        ("cloud|overcast", "Cloudy"), ("clear|fair|sun", "Clear")
    ] if re.search(pattern, sky)), "Other")
    temp = obs["temperature"]["value"]
    return dict(condition=condition, fahrenheit=round(temp*1.8+32) if temp is not None else None,
                date=obs["timestamp"], url=obs["@id"])


def build():
    now = datetime.now(timezone.utc)
    items, failed = [], []
    for source, url, kind in FEEDS:
        try:
            rows = list(topics(source, url, kind, read(url), now))
            print(f"{source}: {len(rows)} eligible topics")
            items.extend(rows)
        except (URLError, OSError, ET.ParseError, ValueError, TypeError) as error:
            failed.append(source)
            print(f"::warning::{source}: {type(error).__name__}")
    try:
        conditions = weather(now)
    except (URLError, OSError, ValueError, TypeError, KeyError) as error:
        failed.append("NWS LaGuardia")
        conditions = None
        print(f"::warning::NWS LaGuardia: {type(error).__name__}")
    return dict(checked=now.isoformat(), items=items, weather=conditions, unavailable=failed)


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(json.dumps(build(), ensure_ascii=False), encoding="utf8")
