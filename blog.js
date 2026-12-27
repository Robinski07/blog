const postList = document.querySelector("#post-list");
const postStatus = document.querySelector("#post-status");
const postDetail = document.querySelector("#post-detail");
const postDetailStatus = document.querySelector("#post-detail-status");
const searchInput = document.querySelector("#post-search");
const isDetailPage = Boolean(postDetail);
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

function renderInlineMarkdown(source, baseUrl) {
    const placeholders = [];
    const hold = (html) => {
        const token = `\u0000${placeholders.length}\u0000`;
        placeholders.push(html);
        return token;
    };

    let text = source.replace(/`([^`]+)`/g, (_, code) =>
        hold(`<code>${escapeHtml(code)}</code>`));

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

    text = escapeHtml(text)
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/__(.+?)__/g, "<strong>$1</strong>")
        .replace(/\*(.+?)\*/g, "<em>$1</em>")
        .replace(/_(.+?)_/g, "<em>$1</em>")
        .replace(/~~(.+?)~~/g, "<del>$1</del>");

    return text.replace(/\u0000(\d+)\u0000/g, (_, index) => placeholders[index]);
}

function renderMarkdown(markdown, baseUrl) {
    const source = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, "");
    const lines = source.split(/\r?\n/);
    const output = [];
    let paragraph = [];
    let listType = null;
    let codeLines = null;

    const flushParagraph = () => {
        if (paragraph.length) {
            output.push(`<p>${renderInlineMarkdown(paragraph.join(" "), baseUrl)}</p>`);
            paragraph = [];
        }
    };
    const closeList = () => {
        if (listType) {
            output.push(`</${listType}>`);
            listType = null;
        }
    };

    for (const line of lines) {
        if (codeLines) {
            if (/^\s*```/.test(line)) {
                output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
                codeLines = null;
            } else {
                codeLines.push(line);
            }
            continue;
        }

        if (/^\s*```/.test(line)) {
            flushParagraph();
            closeList();
            codeLines = [];
            continue;
        }

        const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
        if (heading) {
            flushParagraph();
            closeList();
            const level = heading[1].length;
            output.push(`<h${level}>${renderInlineMarkdown(heading[2], baseUrl)}</h${level}>`);
            continue;
        }

        const unorderedItem = line.match(/^\s*[-*+]\s+(.+)$/);
        const orderedItem = line.match(/^\s*\d+\.\s+(.+)$/);
        const item = unorderedItem || orderedItem;
        if (item) {
            flushParagraph();
            const nextListType = unorderedItem ? "ul" : "ol";
            if (listType !== nextListType) {
                closeList();
                output.push(`<${nextListType}>`);
                listType = nextListType;
            }
            output.push(`<li>${renderInlineMarkdown(item[1], baseUrl)}</li>`);
            continue;
        }

        const quote = line.match(/^\s*>\s?(.*)$/);
        if (quote) {
            flushParagraph();
            closeList();
            output.push(`<blockquote><p>${renderInlineMarkdown(quote[1], baseUrl)}</p></blockquote>`);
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
        output.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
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

function createPostElement(post) {
    const article = document.createElement("article");
    article.className = "post-entry";

    const link = document.createElement("a");
    link.className = "post-card";
    link.href = `post.html?id=${encodeURIComponent(post.id)}`;

    const title = document.createElement("h3");
    title.textContent = post.title;
    link.append(title);

    const metadata = document.createElement("p");
    metadata.className = "post-meta";

    const time = document.createElement("time");
    time.dateTime = post.date;
    time.textContent = formatDate(post.date);
    metadata.append(time, document.createTextNode(` · By ${post.author.name}`));
    link.append(metadata);
    article.append(link);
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
    metadata.append(time, document.createTextNode(` · By ${post.author.name}`));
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
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Could not load ${url}: ${response.status}`);
    }
    return response.json();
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
            const response = await fetch(fileUrl);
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
loadPosts();
