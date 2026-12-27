const postList = document.querySelector("#post-list");
const postStatus = document.querySelector("#post-status");
const postDetail = document.querySelector("#post-detail");
const postDetailStatus = document.querySelector("#post-detail-status");
const searchInput = document.querySelector("#post-search");
const authorList = document.querySelector("#author-list");
const authorProfile = document.querySelector("#author-profile");
const authorStatus = document.querySelector("#author-status");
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
if (isAuthorPage) {
    loadAuthorPage();
} else {
    loadPosts();
}
