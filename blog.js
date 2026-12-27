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

function renderInlineMarkdown(source, baseUrl, footnotes = null) {
    const placeholders = [];
    const hold = (html) => {
        const token = `\u0000${placeholders.length}\u0000`;
        placeholders.push(html);
        return token;
    };

    let text = source.replace(/`([^`]+)`/g, (_, code) =>
        hold(`<code>${highlightCode(code)}</code>`));

    text = text.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
        (match, imageMarker, label, destination, title) => {
            const url = safeUrl(destination, baseUrl, false);
            if (!url) {
                return escapeHtml(match);
            }

            if (imageMarker) {
                return hold(`<img src="${escapeHtml(url)}" alt="${escapeHtml(label)}">`);
            }

            const titleAttribute = title ? ` title="${escapeHtml(title)}"` : "";
            return hold(`<a href="${escapeHtml(url)}"${titleAttribute}>${escapeHtml(label)}</a>`);
        });

    text = text.replace(/\[\^([^\]]+)\]/g, (match, id) => {
        if (!footnotes?.definitions.has(id)) {
            return match;
        }

        const references = footnotes.references.get(id) || [];
        const referenceId = `fnref-${footnoteSlug(id)}-${references.length + 1}`;
        references.push(referenceId);
        footnotes.references.set(id, references);
        return hold(
            `<sup class="footnote-ref" id="${referenceId}"><a href="#fn-${footnoteSlug(id)}">[${escapeHtml(id)}]</a></sup>`
        );
    });

    text = escapeHtml(text)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/__(.+?)__/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>")
        .replace(/_(.+?)_/g, "<em>$1</em>")
        .replace(/~~(.+?)~~/g, "<del>$1</del>")
        .replace(/==(.+?)==/g, "<mark>$1</mark>");

    return text.replace(/\u0000(\d+)\u0000/g, (_, index) => placeholders[index]);
}

function splitTableRow(row) {
    let content = row.trim();
    if (content.startsWith("|")) {
        content = content.slice(1);
    }
    if (content.endsWith("|")) {
        content = content.slice(0, -1);
    }
    return content.split("|").map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function renderMarkdown(markdown, baseUrl) {
    const source = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, "");
    const footnotes = { definitions: new Map(), references: new Map() };
    const lines = [];
    for (const line of source.split(/\r?\n/)) {
        const definition = line.match(/^\s{0,3}\[\^([^\]]+)\]:\s*(.*)$/);
        if (definition) {
            footnotes.definitions.set(definition[1], definition[2]);
        } else {
            lines.push(line);
        }
    }

    const output = [];
    let paragraph = [];
    let listType = null;
    let taskList = false;
    let codeLines = null;
    let codeLanguage = "";

    const flushParagraph = () => {
        if (paragraph.length) {
            output.push(`<p>${renderInlineMarkdown(paragraph.join(" "), baseUrl, footnotes)}</p>`);
            paragraph = [];
        }
    };
    const closeList = () => {
        if (listType) {
            output.push(`</${listType}>`);
            listType = null;
            taskList = false;
        }
    };

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex];
        if (codeLines) {
            if (/^\s*```/.test(line)) {
                output.push(renderCodeBlock(codeLines.join("\n"), codeLanguage));
                codeLines = null;
                codeLanguage = "";
            } else {
                codeLines.push(line);
            }
            continue;
        }

        if (/^\s*```/.test(line)) {
            flushParagraph();
            closeList();
            codeLines = [];
            codeLanguage = line.replace(/^\s*```/, "").trim().split(/\s+/)[0] || "";
            continue;
        }

        const standaloneCode = line.match(/^\s*`([^`]+)`\s*$/);
        if (standaloneCode) {
            flushParagraph();
            closeList();
            output.push(renderCodeBlock(standaloneCode[1]));
            continue;
        }

        if (/^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line)) {
            flushParagraph();
            closeList();
            output.push("<hr>");
            continue;
        }

        const separatorCells = lines[lineIndex + 1]?.includes("|")
            ? splitTableRow(lines[lineIndex + 1])
            : [];
        if (line.includes("|") && separatorCells.length &&
            separatorCells.every((cell) => /^:?-{3,}:?$/.test(cell))) {
            flushParagraph();
            closeList();
            const headers = splitTableRow(line);
            const alignments = separatorCells.map((cell) =>
                cell.startsWith(":") && cell.endsWith(":")
                    ? "center"
                    : cell.endsWith(":")
                        ? "right"
                        : "left");
            const renderCell = (cell, index, tag) => {
                const alignment = alignments[index] || "left";
                const style = ` style="text-align: ${alignment}"`;
                return `<${tag}${tag === "th" ? ' scope="col"' : ""}${style}>${renderInlineMarkdown(cell, baseUrl, footnotes)}</${tag}>`;
            };
            const head = headers.map((cell, index) => renderCell(cell, index, "th")).join("");
            const rows = [];
            lineIndex++;
            while (lineIndex + 1 < lines.length && lines[lineIndex + 1].trim() &&
                lines[lineIndex + 1].includes("|")) {
                lineIndex++;
                const cells = splitTableRow(lines[lineIndex]);
                rows.push(`<tr>${cells.map((cell, index) => renderCell(cell, index, "td")).join("")}</tr>`);
            }
            output.push(
                `<table class="markdown-table"><thead><tr>${head}</tr></thead><tbody>${rows.join("")}</tbody></table>`
            );
            continue;
        }

        const definition = lines[lineIndex + 1]?.match(/^\s*:\s+(.+)$/);
        if (definition && line.trim()) {
            flushParagraph();
            closeList();
            const definitions = [];
            while (lineIndex + 1 < lines.length) {
                const nextDefinition = lines[lineIndex + 1].match(/^\s*:\s+(.+)$/);
                if (!nextDefinition) {
                    break;
                }
                definitions.push(nextDefinition[1]);
                lineIndex++;
            }
            const term = renderInlineMarkdown(line.trim(), baseUrl, footnotes);
            const descriptions = definitions.map((entry) =>
                `<dd>${renderInlineMarkdown(entry, baseUrl, footnotes)}</dd>`).join("");
            output.push(`<dl><dt>${term}</dt>${descriptions}</dl>`);
            continue;
        }

        const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
        if (heading) {
            flushParagraph();
            closeList();
            const level = heading[1].length;
            output.push(`<h${level}>${renderInlineMarkdown(heading[2], baseUrl, footnotes)}</h${level}>`);
            continue;
        }

        const unorderedItem = line.match(/^\s*[-*+]\s+(.+)$/);
        const orderedItem = line.match(/^\s*\d+\.\s+(.+)$/);
        const item = unorderedItem || orderedItem;
        if (item) {
            flushParagraph();
            const nextListType = unorderedItem ? "ul" : "ol";
            const task = item[1].match(/^\[([ xX])\]\s+(.+)$/);
            const nextTaskList = Boolean(task);
            if (listType !== nextListType || taskList !== nextTaskList) {
                closeList();
                output.push(nextTaskList
                    ? `<${nextListType} class="task-list">`
                    : `<${nextListType}>`);
                listType = nextListType;
                taskList = nextTaskList;
            }
            if (task) {
                const checked = /^[xX]$/.test(task[1]) ? " checked" : "";
                output.push(
                    `<li class="task-list-item"><label><input type="checkbox" disabled${checked}><span>${renderInlineMarkdown(task[2], baseUrl, footnotes)}</span></label></li>`
                );
            } else {
                output.push(`<li>${renderInlineMarkdown(item[1], baseUrl, footnotes)}</li>`);
            }
            continue;
        }

        const quote = line.match(/^\s*>\s?(.*)$/);
        if (quote) {
            flushParagraph();
            closeList();
            output.push(`<blockquote><p>${renderInlineMarkdown(quote[1], baseUrl, footnotes)}</p></blockquote>`);
            continue;
        }

        if (!line.trim()) {
            flushParagraph();
            closeList();
            continue;
        }

        paragraph.push(line.trim());
    }

    flushParagraph();
    closeList();
    if (codeLines) {
        output.push(renderCodeBlock(codeLines.join("\n"), codeLanguage));
    }

    if (footnotes.definitions.size) {
        const items = [...footnotes.definitions].map(([id, definition]) => {
            const backrefs = (footnotes.references.get(id) || [])
                .map((referenceId) =>
                    ` <a class="footnote-backref" href="#${referenceId}" aria-label="Back to footnote reference">↩</a>`)
                .join("");
            return `<li id="fn-${footnoteSlug(id)}">${renderInlineMarkdown(definition, baseUrl)}${backrefs}</li>`;
        }).join("");
        output.push(`<section class="footnotes"><h2>Footnotes</h2><ol>${items}</ol></section>`);
    }

    return output.join("\n");
}

function formatDate(date) {
    const [year, month, day] = date.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric"
    }).format(new Date(year, month - 1, day));
}

function renderChapters() {
    if (!chapterList) {
        return;
    }

    const headings = [...document.querySelectorAll(".center h1, .center h2, .center h3")];
    const usedIds = new Set();
    const links = headings.map((heading) => {
        const baseId = heading.textContent.trim().toLocaleLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "chapter";
        let id = baseId;
        let suffix = 2;
        while (usedIds.has(id)) {
            id = `${baseId}-${suffix++}`;
        }
        usedIds.add(id);
        heading.id = id;

        const link = document.createElement("a");
        link.href = `#${id}`;
        link.textContent = heading.textContent;
        link.className = `chapter-link chapter-level-${heading.tagName.slice(1)}`;

        const item = document.createElement("li");
        item.append(link);
        return item;
    });

    chapterList.replaceChildren(...links);
    syncSidebarLayout();
}

function syncSidebarLayout() {
    const sidebars = [...document.querySelectorAll(".sidebar")];
    if (!sidebars.length) {
        return;
    }

    sidebars.forEach((sidebar) => {
        sidebar.style.marginTop = "";
    });
    document.querySelectorAll(".sidebar-box").forEach((box) => {
        box.style.height = "";
    });

    const post = postDetail?.querySelector(".blog-post");
    const layout = document.querySelector(".layout");
    if (post && layout && window.matchMedia("(min-width: 701px)").matches) {
        const top = post.getBoundingClientRect().top - layout.getBoundingClientRect().top;
        sidebars.forEach((sidebar) => {
            sidebar.style.marginTop = `${top}px`;
        });
    }
}

async function loadLatestPosts() {
    if (!latestPostList || !latestPostStatus) {
        return;
    }
    if (window.location.protocol === "file:") {
        latestPostStatus.textContent =
            "Run start-blog.bat to load latest posts.";
        syncSidebarLayout();
        return;
    }

    try {
        const response = await fetchJson("api/latest-posts.json");
        if (!Array.isArray(response.posts)) {
            throw new Error("Latest posts response must contain a posts array.");
        }

        const entries = response.posts.map((post) => {
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.href = `post.html?id=${encodeURIComponent(post.id)}`;
            link.textContent = post.title;
            const metadata = document.createElement("span");
            metadata.className = "latest-post-meta";
            metadata.textContent = `${formatDate(post.date)} · ${post.author.name}`;
            item.append(link, metadata);
            return item;
        });
        latestPostList.replaceChildren(...entries);
        latestPostStatus.textContent = entries.length ? "" : "No blog posts yet.";
        syncSidebarLayout();
    } catch (error) {
        console.error("Could not load latest blog posts.", error);
        latestPostStatus.textContent = "Latest posts could not be loaded.";
        syncSidebarLayout();
    }
}

function createAuthorLink(author) {
    const link = document.createElement("a");
    link.className = "author-link";
    link.href = `author.html?id=${encodeURIComponent(author.id)}`;
    link.textContent = author.name;
    return link;
}

function createPostElement(post) {
    const article = document.createElement("article");
    article.className = "post-entry";

    const link = document.createElement("a");
    link.className = "post-card";
    link.href = `post.html?id=${encodeURIComponent(post.id)}`;

    const title = document.createElement("h3");
    title.textContent = post.title;
    link.append(title);
    article.append(link);

    const metadata = document.createElement("p");
    metadata.className = "post-meta";

    const time = document.createElement("time");
    time.dateTime = post.date;
    time.textContent = formatDate(post.date);
    metadata.append(time, document.createTextNode(" · By "), createAuthorLink(post.author));
    article.append(metadata);
    return article;
}

function createPostDetail(post) {
    const article = document.createElement("article");
    article.className = "blog-post";

    const title = document.createElement("h1");
    title.textContent = post.title;
    article.append(title);

    const metadata = document.createElement("p");
    metadata.className = "post-meta";
    const time = document.createElement("time");
    time.dateTime = post.date;
    time.textContent = formatDate(post.date);
    metadata.append(time, document.createTextNode(" · By "), createAuthorLink(post.author));
    article.append(metadata);

    const content = document.createElement("div");
    content.className = "post-content";
    content.innerHTML = renderMarkdown(post.markdown, post.fileUrl);
    article.append(content);
    return article;
}

function renderPostDetail() {
    const postId = new URLSearchParams(window.location.search).get("id");
    const post = loadedPosts.find((entry) => entry.id === postId);
    if (!post) {
        postDetailStatus.textContent = "That post could not be found.";
        return;
    }

    document.title = `${post.title} - blog - robinski.ch`;
    postDetailStatus.textContent = "";
    postDetail.replaceChildren(createPostDetail(post));
    renderChapters();
}

function renderPosts() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const matchingPosts = loadedPosts.filter((post) => {
        const searchableText = [
            post.title,
            post.summary || "",
            post.author.name,
            post.markdown
        ].join(" ").toLocaleLowerCase();
        return searchableText.includes(query);
    });

    postList.replaceChildren(...matchingPosts.map(createPostElement));
    postStatus.textContent = matchingPosts.length
        ? ""
        : (query ? "No posts match your search." : "No blog posts yet.");
}

async function fetchJson(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
        throw new Error(`Could not load ${url}: ${response.status}`);
    }
    return response.json();
}

function createAuthorProfile(author, posts) {
    const profile = document.createElement("article");
    profile.className = "author-profile";

    const name = document.createElement("h2");
    name.textContent = author.name;
    profile.append(name);

    if (Array.isArray(author.socialLinks) && author.socialLinks.length) {
        const links = document.createElement("ul");
        links.className = "author-social-links";
        for (const socialLink of author.socialLinks) {
            const item = document.createElement("li");
            const url = safeUrl(socialLink.url, document.baseURI);
            if (url) {
                const link = document.createElement("a");
                link.href = url;
                link.textContent = socialLink.label;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                item.append(link);
            } else {
                item.textContent = socialLink.label;
            }
            links.append(item);
        }
        profile.append(links);
    }

    const postsHeading = document.createElement("h3");
    postsHeading.textContent = "Blog posts";
    profile.append(postsHeading);

    const authorPosts = posts.filter((post) => post.authorId === author.id);
    if (authorPosts.length) {
        const list = document.createElement("ul");
        list.className = "author-posts";
        for (const post of authorPosts) {
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.href = `post.html?id=${encodeURIComponent(post.id)}`;
            link.textContent = post.title;
            const time = document.createElement("time");
            time.dateTime = post.date;
            time.textContent = formatDate(post.date);
            item.append(link, document.createTextNode(" · "), time);
            list.append(item);
        }
        profile.append(list);
    } else {
        const emptyMessage = document.createElement("p");
        emptyMessage.textContent = "No blog posts yet.";
        profile.append(emptyMessage);
    }

    return profile;
}

async function loadAuthorPage() {
    if (window.location.protocol === "file:") {
        authorStatus.textContent =
            "Firefox blocks loading local JSON files from file://. Run start-blog.bat to open this blog.";
        return;
    }

    try {
        const [authors, posts] = await Promise.all([
            fetchJson("authors.json"),
            fetchJson("posts.json")
        ]);
        if (!Array.isArray(authors) || !Array.isArray(posts)) {
            throw new Error("Author and post registries must contain JSON arrays.");
        }

        const entries = authors.map((author) => {
            const link = createAuthorLink(author);
            const item = document.createElement("li");
            item.append(link);
            return item;
        });
        authorList.replaceChildren(...entries);

        const authorId = new URLSearchParams(window.location.search).get("id");
        const author = authors.find((entry) => entry.id === authorId);
        if (authorId && !author) {
            authorStatus.textContent = "That author could not be found.";
            document.title = "Author not found - blog - robinski.ch";
            return;
        }

        if (author) {
            document.title = `${author.name} - Authors - blog - robinski.ch`;
            authorProfile.replaceChildren(createAuthorProfile(author, posts));
        }
        authorStatus.textContent = authors.length ? "" : "No authors yet.";
        renderChapters();
    } catch (error) {
        console.error("Could not load blog authors.", error);
        authorStatus.textContent = "Authors could not be loaded. Please try again later.";
    }
}

async function loadPosts() {
    if (window.location.protocol === "file:") {
        const status = isDetailPage ? postDetailStatus : postStatus;
        status.textContent =
            "Firefox blocks loading local JSON and Markdown files from file://. Run start-blog.bat to open this blog.";
        return;
    }

    try {
        const [posts, authors] = await Promise.all([
            fetchJson("posts.json"),
            fetchJson("authors.json")
        ]);
        if (!Array.isArray(posts) || !Array.isArray(authors)) {
            throw new Error("Post and author registries must contain JSON arrays.");
        }

        const authorsById = new Map(authors.map((author) => [author.id, author]));
        loadedPosts = await Promise.all(posts.map(async (post) => {
            if (!/^posts\/[\w./-]+\.md$/.test(post.file) || post.file.includes("..")) {
                throw new Error(`Invalid markdown file path for "${post.title}".`);
            }
            const author = authorsById.get(post.authorId);
            if (!author) {
                throw new Error(`Unknown author "${post.authorId}" for "${post.title}".`);
            }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date)) {
                throw new Error(`Invalid date for "${post.title}".`);
            }

            const fileUrl = new URL(post.file, document.baseURI);
            const response = await fetch(fileUrl, { cache: "no-store" });
            if (!response.ok) {
                throw new Error(`Could not load ${post.file}: ${response.status}`);
            }
            return {
                ...post,
                author,
                fileUrl: fileUrl.href,
                markdown: await response.text()
            };
        }));

        loadedPosts.sort((first, second) => second.date.localeCompare(first.date));
        if (isDetailPage) {
            renderPostDetail();
        } else {
            renderPosts();
        }
    } catch (error) {
        console.error("Could not load blog posts.", error);
        const status = isDetailPage ? postDetailStatus : postStatus;
        status.textContent = "Blog posts could not be loaded. Please try again later.";
    }
}

if (searchInput) {
    searchInput.addEventListener("input", renderPosts);
}
if (postDetail) {
    postDetail.addEventListener("click", async (event) => {
        if (!(event.target instanceof Element)) {
            return;
        }
        const button = event.target.closest(".copy-code");
        if (!button || !postDetail.contains(button)) {
            return;
        }

        const code = button.parentElement.querySelector("code");
        try {
            if (!code || !navigator.clipboard?.writeText) {
                throw new Error("Clipboard access is unavailable.");
            }
            await navigator.clipboard.writeText(code.textContent);
            button.textContent = "Copied!";
        } catch (error) {
            console.error("Could not copy code block.", error);
            button.textContent = "Copy failed";
        }

        window.setTimeout(() => {
            if (button.isConnected) {
                button.textContent = "Copy";
            }
        }, 1500);
    });
}
window.addEventListener("resize", syncSidebarLayout);
renderChapters();
loadLatestPosts();
if (isAuthorPage) {
    loadAuthorPage();
} else {
    loadPosts();
}
