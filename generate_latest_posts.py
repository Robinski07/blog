import json
from datetime import date
from pathlib import Path
from urllib.parse import quote


ROOT = Path(__file__).resolve().parent


def build_latest_posts(posts, authors):
    authors_by_id = {author["id"]: author for author in authors}
    latest_posts = []

    for post in posts:
        date.fromisoformat(post["date"])
        author = authors_by_id[post["authorId"]]
        latest_posts.append({
            "id": post["id"],
            "title": post["title"],
            "date": post["date"],
            "author": {
                "id": author["id"],
                "name": author["name"],
            },
            "url": f"../post.html?id={quote(post['id'], safe='')}",
        })

    latest_posts.sort(key=lambda post: post["date"], reverse=True)
    return {"posts": latest_posts[:3]}


def main():
    posts = json.loads((ROOT / "posts.json").read_text(encoding="utf-8"))
    authors = json.loads((ROOT / "authors.json").read_text(encoding="utf-8"))
    response = build_latest_posts(posts, authors)

    output = ROOT / "api" / "latest-posts.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(response, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
