import { DynamicElement } from "../../core/dynamic-element.js";
import { api } from "../../core/api-client.js";
import escapeAttr from "../../assets/js/utils/escape-attr.js";
import { formatDate } from "../../core/utils/date-transformer.js";

// Comments on an ATM's current outage, used only for ATMs that are not working:
// the dashboard's "Չաշխատող" popup (with `collapsed`) and the ATM profile page.
class OutageComments extends DynamicElement {
    constructor() {
        super();
        this.state = { isLoading: false, error: "", comments: null, draft: "", open: false };
    }

    onConnected() {
        // `collapsed` waits for a click, so the popup doesn't send one request per ATM when it opens
        if (!this.hasAttribute("collapsed")) this.openComments();
    }

    openComments() {
        this.setState({ open: true });
        this.fetchComments();
    }

    async fetchComments() {
        try {
            // data: { atm_id, is_not_working, comments: [{ id, user_id, author_name, comment, created_at }] }
            const response = await this.fetchData(`/atm/${this.getAttr("atm-id")}/outage-comments`);
            this.setState({ comments: response.data.comments });
        } catch (err) {
            console.error("❌ Error fetching outage comments:", err);
            this.setState({
                comments: [],
                error: err?.data?.errors || err?.message || "Մեկնաբանությունները բեռնել չհաջողվեց",
            });
        }
    }

    addEventListeners() {
        const toggle = this.$(".message");
        if (toggle) this.addListener(toggle, "click", this.openComments);

        const form = this.$("form");
        if (form) this.addListener(form, "submit", this.handleSubmit);
    }

    async handleSubmit(e) {
        e.preventDefault();
        const comment = this.$("input").value.trim();

        if (!comment) {
            this.setState({ error: "Գրեք մեկնաբանությունը" });
            return;
        }

        // keep the text in state: the re-render below would otherwise empty the field
        this.setState({ isLoading: true, error: "", draft: comment });

        try {
            const response = await api.post(`/atm/${this.getAttr("atm-id")}/outage-comments`, { comment });

            // the API can also refuse with HTTP 200 and success: false; keep the text then
            if (response?.success === false) {
                this.setState({ error: response.errors || "Ավելացնել չհաջողվեց" });
                return;
            }

            this.setState({ draft: "" });
            await this.fetchComments();
        } catch (err) {
            // api-client puts the backend's response body on err.data
            this.setState({ error: err?.data?.errors || err?.message || "Ավելացնել չհաջողվեց" });
        } finally {
            this.setState({ isLoading: false });
        }
    }

    template() {
        const { open, comments, error, draft, isLoading } = this.state;

        if (!open) {
            return `<div class="message" style="display:inline-flex"><i class="icon icon-message"></i><span>Մեկնաբանություններ</span></div>`;
        }

        return `
            ${
                comments?.length
                    ? `<div class="modal__messages">
                        ${comments
                            .map(
                                (item) => `
                            <div class="modal__message">
                                <div class="modal__message-meta">${item.author_name} · ${formatDate(item.created_at)}</div>
                                <div class="modal__message-text">${item.comment}</div>
                            </div>`
                            )
                            .join("")}
                       </div>`
                    : comments
                    ? `<div class="atm-item__label">Մեկնաբանություններ դեռ չկան</div>`
                    : ""
            }
            ${error ? `<div class="error color-red" style="margin-top:12px">${error}</div>` : ""}
            <form class="flex align-middle" style="gap:12px; margin-top:16px">
                <div class="form__item" style="flex:1; margin-bottom:0">
                    <!-- white: inputs have no background of their own, and the popup's card turns gray on hover -->
                    <input type="text" maxlength="2000" placeholder="Նոր մեկնաբանություն" value="${escapeAttr(draft)}" style="background-color:#fff" />
                </div>
                <button type="submit" class="btn btn_md btn_blue" ${isLoading ? "disabled" : ""}>
                    <span>${isLoading ? "Կատարվում է …" : "Ավելացնել"}</span>
                </button>
            </form>
        `;
    }
}

customElements.define("outage-comments", OutageComments);
