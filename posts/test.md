---
date: 27.12.2026
author: robinski.ch
title: Test Post
---

# Test title

Testing the markdown syntax.

**Bold**

*italic*

> Block Quote

Ordered List:
1. Milk
2. Eggs
3. Cheese

Unordered List:
- England
- Germany
- France

`print(Hello World)`

---

[Link](https://robinski.ch)

![Image](https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/Vulpes_vulpes_ssp_fulvus.jpg/250px-Vulpes_vulpes_ssp_fulvus.jpg?utm_source=en.wikipedia.org&utm_campaign=parser&utm_content=thumbnail)

Table

| Date | Activity |
| ------- | ------- |
| 20.09.2026 | Swimming |

Code Block
```JavaScript
const postList = document.querySelector("#post-list");
const postStatus = document.querySelector("#post-status");
const postDetail = document.querySelector("#post-detail");
const postDetailStatus = document.querySelector("#post-detail-status");
const searchInput = document.querySelector("#post-search");
const authorList = document.querySelector("#author-list");
const authorProfile = document.querySelector("#author-profile");
const authorStatus = document.querySelector("#author-status");
const chapterList = document.querySelector("#chapter-list");
const latestPostList = document.querySelector("#latest-post-list");
const latestPostStatus = document.querySelector("#latest-post-status");
const isDetailPage = Boolean(postDetail);
const isAuthorPage = Boolean(authorList);
let loadedPosts = [];

function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function safeUrl(value, baseUrl, allowMailto = true) {
    try {
        const url = new URL(value, baseUrl);
        if (url.protocol === "https:" || url.protocol === "http:" ||
            (allowMailto && url.protocol === "mailto:")) {
            return url.href;
        }
    } catch (error) {
        return null;
    }

    return null;
}

function highlightCode(source) {
    const keywords = new Set(
        "and as async await break class const continue def else elif false finally for from function if import in is lambda let not null or pass private public return self static try var while with yield".split(" ")
    );
    const functions = new Set(["echo", "log", "print", "read-host", "write-host"]);
    const tokenPattern = /#[^\r\n]*|\/\/[^\r\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\$[A-Za-z_]\w*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][\w-]*(?=\s*\()|\b[A-Za-z_][\w-]*\b|[=+\-*\/%<>!]+/g;
    let highlighted = "";
    let lastIndex = 0;

    for (const match of source.matchAll(tokenPattern)) {
        const token = match[0];
        let tokenType = "";
        if (token.startsWith("#") || token.startsWith("//")) {
            tokenType = "comment";
        } else if (/^["'`]/.test(token)) {
            tokenType = "string";
        } else if (token.startsWith("$")) {
            tokenType = "variable";
        } else if (/^\d/.test(token)) {
            tokenType = "number";
        } else if (/^[=+\-*\/%<>!]+$/.test(token)) {
            tokenType = "operator";
        } else if (keywords.has(token.toLowerCase())) {
            tokenType = "keyword";
        } else if (functions.has(token.toLowerCase()) ||
            /^\s*\(/.test(source.slice(match.index + token.length))) {
            tokenType = "function";
        }

        highlighted += escapeHtml(source.slice(lastIndex, match.index));
        highlighted += tokenType
            ? `<span class="code-${tokenType}">${escapeHtml(token)}</span>`
            : escapeHtml(token);
        lastIndex = match.index + token.length;
    }

    return highlighted + escapeHtml(source.slice(lastIndex));
}

function renderCodeBlock(source, language = "") {
    const languageClass = /^[\w+-]+$/.test(language)
        ? ` class="language-${escapeHtml(language.toLowerCase())}"`
        : "";
    return `<pre class="code-block"><button class="copy-code" type="button">Copy</button><code${languageClass}>${highlightCode(source)}</code></pre>`;
}

function footnoteSlug(id) {
    return id.replace(/[^a-zA-Z0-9_-]/g, "-") || "note";
}
```

Here's a sentence with a footnote. [^1]

[^1]: This is the footnote. 

term
: definition 

Task List
- [x] Write the press release
- [ ] Update the website
- [ ] Contact the media 

Emoji: :joy:

I need to highlight these ==very important words==. 