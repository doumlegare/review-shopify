(() => {
function reviewsEndpoint({ path, product }, page, rating) {
  if (!/^\/(?:apps|a|community|tools)\/[a-zA-Z0-9_-]+$/.test(path)) throw new Error("Invalid proxy path");
  const params = new URLSearchParams({ product, page });
  if (rating) params.set("rating", rating);
  return path + "?" + params;
}

function reviewCount(labels, count) {
  return labels[count === 1 ? "countOne" : "countMany"].replace("%count%", count);
}

function ratingText(labels, { average, count }) {
  const value = new Intl.NumberFormat(labels.language, { maximumFractionDigits: 1 }).format(average);
  return labels.rating.replace("%rating%", value) + " · " + reviewCount(labels, count);
}

const initialLoads = new Map();

function loadReviews(url, signal) {
  const read = async (options) => {
    const response = await fetch(url, { headers: { Accept: "application/json" }, ...options });
    if (!response.ok) throw new Error("Load failed");
    return response.json();
  };
  if (signal) return read({ signal });
  if (!initialLoads.has(url)) initialLoads.set(url, read().finally(() => initialLoads.delete(url)));
  return initialLoads.get(url);
}

if (!customElements.get("review-rating")) {
  customElements.define("review-rating", class extends HTMLElement {
    async connectedCallback() {
      const badge = this.querySelector("[data-rating-badge]");
      const placeholder = this.querySelector("[data-rating-placeholder]");
      try {
        const { summary } = await loadReviews(reviewsEndpoint(this.dataset, 0));
        if (summary.count) {
          badge.style.setProperty("--review-rating-fill", `${summary.average * 20}%`);
          this.querySelector("[data-rating-text]").textContent = ratingText(this.dataset, summary);
          badge.hidden = false;
          if (placeholder) placeholder.hidden = true;
          return;
        }
      } catch {
        // Keep the storefront clear when ratings are temporarily unavailable.
      }
      if (placeholder) placeholder.hidden = !badge.hidden;
    }
  });
}

if (!customElements.get("review-reviews")) {
  customElements.define("review-reviews", class extends HTMLElement {
    connectedCallback() {
      if (this.events) return;
      this.events = new AbortController();
      const { signal } = this.events;
      this.page = 0;
      this.rating = "";
      this.list = this.querySelector("[data-reviews]");
      this.more = this.querySelector("[data-more]");
      this.form = this.querySelector("form");
      this.filters = this.querySelector("[data-filters]");
      this.controls = this.querySelector("[data-slider-controls]");
      this.more.addEventListener("click", () => this.load(this.page + 1), { signal });
      this.form?.addEventListener("submit", (event) => {
        event.preventDefault();
        const button = this.form.querySelector("button");
        button.disabled = true;
        import(this.dataset.photoScript).then(({ submitReview }) =>
          submitReview(this.form, reviewsEndpoint(this.dataset, 0), this.dataset)
        ).catch(() => {
          const result = this.querySelector("[data-result]");
          result.textContent = this.dataset.error;
          result.hidden = false;
        }).finally(() => { button.disabled = false; });
      }, { signal });
      this.filters?.addEventListener("click", (event) => {
        const button = event.target.closest("[data-filter]");
        if (button) void this.load(0, button.dataset.filter);
      }, { signal });
      this.bindCarousel(signal);
      void this.load(0);
    }

    disconnectedCallback() {
      this.events?.abort();
      this.events = null;
      this.request?.abort();
      this.resize?.disconnect();
    }

    textNode(tag, value) {
      const element = document.createElement(tag);
      element.textContent = value;
      return element;
    }

    reviewItem(review) {
      const item = document.createElement("li");
      const stars = this.textNode("span", "★".repeat(review.rating) + "☆".repeat(5 - review.rating));
      stars.className = "review-reviews__stars";
      stars.setAttribute("role", "img");
      stars.setAttribute("aria-label", this.dataset.rating.replace("%rating%", review.rating));
      const date = this.textNode("small", new Date(review.created_at).toLocaleDateString(this.dataset.language));
      item.append(stars, this.textNode("p", review.author), this.textNode("p", review.body), date);
      if (review.photos?.length && this.dataset.photoScript) {
        import(this.dataset.photoScript).then(({ gallery }) => item.append(
          gallery(review.photos, reviewsEndpoint(this.dataset, 0), this.dataset.photoLabel),
        )).catch(() => {});
      }
      if (review.reply) {
        const reply = document.createElement("div");
        reply.className = "review-reviews__reply";
        reply.append(this.textNode("strong", this.dataset.reply), this.textNode("p", review.reply));
        item.append(reply);
      }
      return item;
    }

    updateFilters(distribution, rating) {
      if (!this.filters) return;
      const counts = new Map(distribution.map(({ rating, count }) => [String(rating), count]));
      const total = distribution.reduce((sum, { count }) => sum + count, 0);
      for (const button of this.filters.querySelectorAll("[data-filter]")) {
        const value = button.dataset.filter;
        button.setAttribute("aria-pressed", String(value === rating));
        if (!value) continue;
        const count = counts.get(value) ?? 0;
        button.setAttribute("aria-label", this.dataset.rating.replace("%rating%", value) + " · " + reviewCount(this.dataset, count));
        button.querySelector("[data-filter-count]").textContent = count;
        button.querySelector("[data-bar]").style.width = (total ? count / total * 100 : 0) + "%";
      }
      this.filters.hidden = false;
    }

    async load(page, rating = this.rating) {
      this.request?.abort();
      const request = new AbortController();
      this.request = request;
      const error = this.querySelector("[data-load-error]");
      this.more.disabled = true;
      this.list.setAttribute("aria-busy", "true");
      error.hidden = true;
      try {
        const url = reviewsEndpoint(this.dataset, page, rating);
        const { reviews, summary, distribution, hasMore, ready } = await loadReviews(url, page || rating ? request.signal : undefined);
        if (request.signal.aborted) return;
        const aggregate = this.querySelector("[data-summary]");
        if (aggregate) {
          aggregate.textContent = summary.count ? ratingText(this.dataset, summary) : this.dataset.empty;
        }
        const cards = reviews.map((review) => this.reviewItem(review));
        if (page === 0) {
          this.list.replaceChildren(...cards);
          this.list.scrollLeft = 0;
        } else {
          this.list.append(...cards);
        }
        this.list.hidden = !this.list.children.length;
        this.more.hidden = !hasMore;
        this.page = page;
        this.rating = rating;
        this.updateFilters(distribution ?? [], rating);
        const empty = this.querySelector("[data-empty-filter]");
        const filterStatus = this.querySelector("[data-filter-status]");
        empty.hidden = !rating || this.list.children.length > 0;
        empty.textContent = this.dataset.filterEmpty;
        const filteredCount = distribution?.find((item) => String(item.rating) === rating)?.count ?? 0;
        filterStatus.textContent = rating ? reviewCount(this.dataset, filteredCount) : "";
        const write = this.querySelector("[data-write]");
        if (write) write.hidden = !ready;
        this.updateCarousel();
      } catch {
        if (request.signal.aborted) return;
        error.textContent = this.dataset.error;
        error.hidden = false;
      } finally {
        if (this.request === request) {
          this.more.disabled = false;
          this.list.removeAttribute("aria-busy");
        }
      }
    }

    bindCarousel(signal) {
      if (!this.controls) return;
      this.previous = this.controls.querySelector("[data-previous]");
      this.next = this.controls.querySelector("[data-next]");
      this.previous.addEventListener("click", () => this.moveCarousel(-1), { signal });
      this.next.addEventListener("click", () => this.moveCarousel(1), { signal });
      this.list.addEventListener("scroll", () => this.updateCarousel(), { passive: true, signal });
      this.resize = new ResizeObserver(() => this.updateCarousel());
      this.resize.observe(this.list);
    }

    moveCarousel(direction) {
      if (!this.list.firstElementChild) return;
      const style = getComputedStyle(this.list);
      const step = this.list.firstElementChild.getBoundingClientRect().width + (parseFloat(style.columnGap) || 0);
      this.list.scrollBy({
        left: step * direction * (style.direction === "rtl" ? -1 : 1),
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }

    updateCarousel() {
      if (!this.controls) return;
      const overflow = this.list.scrollWidth - this.list.clientWidth;
      const position = Math.abs(this.list.scrollLeft);
      this.controls.hidden = overflow <= 2;
      this.previous.disabled = position <= 2;
      this.next.disabled = position >= overflow - 2;
    }

  });
}
})();
