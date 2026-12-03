import { DynamicElement } from "../core/dynamic-element.js";
import { api } from "../core/api-client.js";
import encode from "../assets/js/utils/encode.js";
import "../components/dynamic/modal-popup.js";
import "../components/dynamic/select-box.js";

// User Management: the only page an admin sees (see the guard in core/router.js)
class UsersPage extends DynamicElement {
    constructor() {
        super();
        this.state = { isLoading: false, error: "", users: null, roles: [] };
    }

    onConnected() {
        this.fetchUsers();
        this.fetchRoles();
    }

    async fetchUsers() {
        try {
            const response = await this.fetchData("/account/users");

            // the API can also refuse with HTTP 200 and success: false
            if (response?.success === false) {
                this.setState({ error: response.errors || "Օգտատերերին բեռնել չհաջողվեց" });
                return;
            }

            this.setState({ users: response.data, error: "" });
        } catch (err) {
            console.error("❌ Error fetching users:", err);
            this.setState({ error: err?.data?.errors || err?.message || "Օգտատերերին բեռնել չհաջողվեց" });
        }
    }

    async fetchRoles() {
        try {
            const response = await this.fetchData("/account/roles");
            const options = response.data.map((r) => ({
                value: r.id,
                label: r.name,
            }));

            this.setState({ roles: options });
        } catch (err) {
            console.error("❌ Error fetching roles:", err);
            this.setState({ roles: [] });
        }
    }

    addEventListeners() {
        const addBtn = this.$(".add-segment-btn");
        if (addBtn) {
            this.addListener(addBtn, "click", this.openCreatePopup);
        }
    }

    openCreatePopup() {
        const modal = document.createElement("modal-popup");
        document.body.appendChild(modal);

        modal.renderModal({
            title: "Ստեղծել օգտատեր",
            // modal__chart is the popups' two-column grid (also used in atm-details); it keeps the fields in line with the title
            bodyClass: "modal__chart",
            bodyContent: `
                <div class="form__item">
                    <label for="firstName">Անուն</label>
                    <input id="firstName" class="w-100" type="text" />
                </div>
                <div class="form__item">
                    <label for="lastName">Ազգանուն</label>
                    <input id="lastName" class="w-100" type="text" />
                </div>
                <div class="form__item">
                    <label for="login">Լոգին</label>
                    <input id="login" class="w-100" type="text" autocomplete="off" />
                </div>
                <div class="form__item">
                    <label for="email">Էլ. փոստ</label>
                    <input id="email" class="w-100" type="email" />
                </div>
                <div class="form__item">
                    <label for="password">Գաղտնաբառ</label>
                    <!-- new-password: stops the browser from filling in the admin's own saved password -->
                    <input id="password" class="w-100" type="password" autocomplete="new-password" />
                </div>
                <div class="form__item">
                    <label for="roleId">Դեր</label>
                    <select-box id="roleId" placeholder="Ընտրել դերը" options="${encode(this.state.roles)}"></select-box>
                </div>
            `,
            // same buttons as the date-range popup (core/utils/date-utils.js)
            footerContent: `
                <div class="error color-red" id="create-user-error"></div>
                <div class="modal__buttons">
                    <button type="button" class="cancel btn btn_md btn_white"><span>Չեղարկել</span></button>
                    <button type="button" class="btn btn_md btn_blue" id="create-user-btn"><span>Հաստատել</span></button>
                </div>
            `,
        });

        modal.querySelector(".cancel")?.addEventListener("click", () => modal.remove());

        const submitBtn = modal.querySelector("#create-user-btn");
        const errorEl = modal.querySelector("#create-user-error");

        submitBtn?.addEventListener("click", async () => {
            const value = (id) => String(modal.querySelector(`#${id}`)?.value ?? "").trim();
            // names as the API expects them
            const user = {
                FirstName: value("firstName"),
                LastName: value("lastName"),
                Login: value("login"),
                Email: value("email"),
                Password: modal.querySelector("#password")?.value ?? "", // not trimmed: spaces can be part of a password
                RoleID: value("roleId"),
            };

            if (Object.values(user).some((v) => !v)) {
                errorEl.textContent = "Լրացրեք բոլոր դաշտերը";
                return;
            }

            errorEl.textContent = "";
            submitBtn.disabled = true;

            try {
                // the API takes the details in the address (like login); URLSearchParams keeps & + # in a password intact
                const response = await api.post(`/account/create-user?${new URLSearchParams(user)}`);

                // the API can also refuse with HTTP 200 and success: false; keep the form open then
                if (response?.success === false) {
                    errorEl.textContent = response.errors || "Ստեղծել ձախողվեց";
                    submitBtn.disabled = false;
                    return;
                }

                modal.remove();
                this.fetchUsers();
            } catch (err) {
                // api-client puts the backend's response body on err.data
                errorEl.textContent = err?.data?.errors || err?.message || "Ստեղծել ձախողվեց";
                submitBtn.disabled = false;
            }
        });
    }

    template() {
        if (this.state.error) {
            return /*html*/ `
            <div class="row">
                <div class="column sm-12">
                    <div class="error color-red">${this.state.error}</div>
                </div>
            </div>
            `;
        }

        if (this.state.users == null) {
            return /*html*/ `
            <div class="row">
                <div class="column sm-12">
                    <div class="loading">
                        <div class="loading__spinner spinner"></div>
                        <div class="loading__text">Տվյալները բեռնվում են…</div>
                    </div>
                </div>
            </div>
            `;
        }

        // a user carries only role_id; the role's name comes from the roles list
        const roleName = (id) => this.state.roles.find((r) => r.value === id)?.label ?? "";
        const rows = this.state.users
            .map(
                (user) => `
                <tr>
                    <td>${user.first_name ?? ""}</td>
                    <td>${user.last_name ?? ""}</td>
                    <td>${user.login ?? ""}</td>
                    <td>${user.email ?? ""}</td>
                    <td>${roleName(user.role_id)}</td>
                </tr>
            `
            )
            .join("");

        return /* html */ `
        <div class="row">
            <div class="column">
                <div class="container">
                    <div class="segments-page">
                        <div class="segments-header">
                            <h2>Օգտատերեր</h2>
                            <button class="btn btn_blue add-segment-btn">+ Ավելացնել</button>
                        </div>

                        <table>
                            <thead>
                                <tr>
                                    <th>Անուն</th>
                                    <th>Ազգանուն</th>
                                    <th>Լոգին</th>
                                    <th>Էլ. փոստ</th>
                                    <th>Դեր</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows || `<tr><td colspan="5">Օգտատերեր չկան</td></tr>`}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
        `;
    }
}

customElements.define("users-page", UsersPage);
