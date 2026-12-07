import { ContainerTop } from "../components/ui/containerTop.js";
import { LineChart } from "../components/ui/lineChart.js";
import { DynamicElement } from "../core/dynamic-element.js";
import { pollingService } from "../core/polling-service.js";
import { store } from "../core/store/store.js";
import "../components/dynamic/chartComponent.js";
import "../components/dynamic/modal-popup.js";
import "../components/static/changeIndicator.js";
import "../components/dynamic/infoCard.js";
import "../components/dynamic/doughnutChart.js";
import encode from "../assets/js/utils/encode.js";

class AtmsDashboard extends DynamicElement {
    constructor() {
        super();
        this.state = {
            selectedRegion: null,
            selectedCity: null,
            summary: null,
        };

        this.incashmentChart = null;
        this.commentsData = [];
        this.worktimeChart = null;
        this.transactionsAmountChart = null;
        this.latestSummaryUrl = null;
    }

    onConnected() {
        this.fetchSummary();
        this.setupPolling();
    }

    setupPolling() {
        // Register top-stats polling endpoint
        pollingService.register("topStats", "/dashboard/top-stats", 2000);

        // register() keeps the old URL when coming back to the dashboard, so always set the current filter
        const { selectedRegion, selectedCity } = store.getState();
        pollingService.setEndpoint("topStats", this.topStatsUrl(selectedRegion, selectedCity));

        // Subscribe to polling updates
        this.unsubscribeTopStats = pollingService.subscribe("topStats", (data, error) => {
            if (error) {
                console.error("Top stats polling error:", error);
                return;
            }

            if (data) {
                console.log("Received top stats data:", data);
                this.updateTopStats(data.data);
                // You can handle the data here - update attributes, call methods, etc.
                // For now, just logging so you can see it's working
            }
        });
    }

    topStatsUrl(region, city) {
        const queryString = new URLSearchParams();

        if (region) queryString.append("province", region);

        if (city) queryString.append("city", city);

        let url = `/dashboard/top-stats?${queryString}`;
        return url.endsWith("?") ? url.slice(0, -1) : url;
    }

    updateTopStats(data) {
        this.$("#total-balance").setAttribute("value", data.total_atm_balance);
        this.$("#total-atms").setAttribute("value", data.total_atms);
        this.$("#not-working-atms").setAttribute("value", data.not_working_atm_count);
        this.$("#empty-cassettes").setAttribute("value", data.empty_cassettes_count);
        this.$("#almost-empty-cassettes").setAttribute("value", data.almost_empty_cassettes_count);
        this.$("#taken-cards").setAttribute("value", data.taken_cards_count);
    }

    onDisconnected() {
        // Clean up polling subscription
        if (this.unsubscribeTopStats) {
            this.unsubscribeTopStats();
        }
    }

    onStoreChange(storeState) {
        const region = storeState.selectedRegion;
        const city = storeState.selectedCity;
        pollingService.setEndpoint("topStats", this.topStatsUrl(region, city));

        if (region !== this.state.selectedRegion || city !== this.state.selectedCity) {
            this.fetchSummary(region, city);
        }
    }

    async fetchSummary(region, city) {
        const queryString = new URLSearchParams();

        if (region) queryString.append("province", region);

        if (city) queryString.append("city", city);

        let url = `/dashboard/summary?${queryString}`;
        url = url.endsWith("?") ? url.slice(0, -1) : url;
        this.latestSummaryUrl = url;

        try {
            const response = await this.fetchData(url);
            // A newer filter was requested while waiting: skip this old answer
            if (url !== this.latestSummaryUrl) return;
            this.setState({
                selectedRegion: region,
                selectedCity: city,
                summary: response.data,
            });
        } catch (err) {
            if (url !== this.latestSummaryUrl) return;
            console.error("❌ Error fetching summary:", err);
            this.setState({ summary: null });
        }
    }

    async fetchComments() {
        try {
            const response = await this.fetchData("/dashboard/comments");
            this.commentsData = response.data;
        } catch (err) {
            console.error("❌ Error fetching comments:", err);
            this.commentsData = [];
        }
    }

    onAfterRender() {
        this.worktimeChart = this.$("#worktime-bar-chart");
        this.incashmentChart = this.$("#line-chart-transit");
        this.transactionsAmountChart = this.$("#line-chart");
    }

    addEventListeners() {
        this.workTimeChange();
        this.incashmentChange();
        this.transactionsAmountChange();
    }

    incashmentChange() {
        if (this.incashmentChart) {
            this.addListener(this.incashmentChart, "chart-changed", (e) => {
                let data = e.detail.data;

                this.$("#inc_count").setAttribute("value", data.total_encashments);
                this.$("#inc_collected").setAttribute("value", data.total_collected_amount);
                this.$("#inc_amount").setAttribute("value", data.total_added_amount);
                this.$("#inc_empty").setAttribute("value", data.yesterday_marked_as_empty);
            });
        }
    }

    transactionsAmountChange() {
        if (this.transactionsAmountChart) {
            this.addListener(this.transactionsAmountChart, "chart-changed", (e) => {
                let data = e.detail.data;

                this.$("#dispense").setAttribute("value", data.total_dispense_amount);
                this.$("#dispense").setAttribute("trend", data.dispense_amount_percent_change);

                this.$("#deposit").setAttribute("value", data.total_deposit_amount);
                this.$("#deposit").setAttribute("trend", data.deposit_amount_percent_change);
            });
        }
    }

    workTimeChange() {
        if (this.worktimeChart) {
            this.addListener(this.worktimeChart, "chart-changed", (e) => {
                let data = e.detail.data;
                let atmWorkingPercent = this.$("#atm_working_percent");
                let atmNonWorkingPercent = this.$("#atm_non_working_percent");

                atmWorkingPercent.setAttribute("value", `${data.total_working_percent}%`);
                atmWorkingPercent.setAttribute("duration", `${data.total_working_time}`);

                atmNonWorkingPercent.setAttribute("value", `${data.total_non_working_percent}%`);
                atmNonWorkingPercent.setAttribute("duration", `${data.total_non_working_time}`);
            });
        }
    }

    template() {
        let generalData = this.state.summary;
        if (!generalData) {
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

        const transactionsData = generalData.transactionsInfo;
        const encashmentData = generalData.encashmentInfo;
        const atmWorkHours = generalData.atmWorkHours;

        const transactionDaily = generalData.hourly_transactions;
        const encashmentsDaily = generalData.hourly_encashments;
        const atmPrductivityDaily = generalData.atmWorkHoursDaily;

        return /* html */ `
        <div class="row">
            <div class="column sm-2">
                <info-card
                    id="total-balance"
                    title="Առկա գումար"
                    value="${generalData.total_atm_balance}"
                    value-currency="֏"
                    icon="icon icon-coins"
                    highlight>
                </info-card>
            </div>
            <div class="column sm-2">
                <info-card
                    id="total-atms"
                    title="Բանկոմատների թիվ"
                    value="${generalData.total_atms}"
                    icon="icon icon-box">
                </info-card>
            </div>
            <div class="column sm-2">
                <info-card
                    id="not-working-atms"
                    title="Չաշխատող"
                    value="${generalData.not_working_atm_count}"
                    value-color="color-red"
                    icon="icon icon-x-octagon"
                    button-text="Տեսնել"                    
                    data-endpoint="/dashboard/not-working-atms">
                </info-card>
            </div>
            <div class="column sm-2">
                <info-card
                    id="empty-cassettes"
                    title="Դատարկ"
                    value="${generalData.empty_cassettes_count}"
                    value-color="color-red"
                    icon="icon icon-minus-circle"
                    button-text="Տեսնել"
                    data-endpoint="/dashboard/empty-cassettes">
                </info-card>
            </div>
            <div class="column sm-2">
                <info-card
                    id="almost-empty-cassettes"
                    title="Վերջացող"
                    value="${generalData.almost_empty_cassettes_count}"
                    icon="icon icon-box"
                    value-color="color-orange"
                    button-text="Տեսնել"
                    data-endpoint="/dashboard/almost-empty-cassettes">
                </info-card>
            </div>
            <div class="column sm-2">
                <info-card
                    id="taken-cards"
                    title="Առգրավված քարտեր"
                    value="${generalData.taken_cards_count}"
                    value-color="color-red"
                    icon="icon icon-card"
                    button-text="Տեսնել"
                    data-endpoint="/dashboard/taken-cards">
                </info-card>
            </div>
        </div>
        <div class="row">
            <div class="column sm-6">
                <div class="container">
                    <container-top icon="icon-trending-up" title="Գործարքների գումար" link-text="Մանրամասն" link-href="inout"> </container-top>
                    <div class="infos infos_margin">
                        <info-card
                            id='dispense'
                            title="Կանխիկացված գումար"
                            value="${transactionsData.total_dispense_amount}"
                            value-currency="֏" value-color="color-green"
                            trend="${transactionsData.dispense_amount_percent_change}"
                            show-border="true">
                        </info-card>
                        <info-card
                            id='deposit'
                            title="Մուտքագրված գումար"
                            value="${transactionsData.total_deposit_amount}"
                            value-currency="֏"
                            value-color="color-blue"
                            trend="${transactionsData.deposit_amount_percent_change}"
                            show-border="true">
                        </info-card>
                    </div>
                    <chart-component
                        id="line-chart"
                        chart-type="line"
                        chart-data='${JSON.stringify(transactionDaily || {})}'
                        api-url="/dashboard/transactions-in-days"
                        ${this.attrIf("city", this.state.selectedCity)}
                        ${this.attrIf("region", this.state.selectedRegion)}></chart-component>
                </div>
            </div>
            <div class="column sm-6">
                <div class="container">
                    <container-top icon="icon-chart" title="Գործարքների քանակ" link-text="Մանրամասն" link-href="inout"> </container-top>
                    <chart-component
                        id="pie-chart"
                        chart-type="doughnut"
                        api-url="/dashboard/transactions-in-days"
                        chart-data='${JSON.stringify(transactionsData || {})}'
                        ${this.attrIf("city", this.state.selectedCity)}
                        ${this.attrIf("region", this.state.selectedRegion)}
                      ></chart-component>
                </div>
            </div>
        </div>
        <div class="row">
            <div class="column sm-12">
                <div class="container">
                    <container-top icon="icon-coins" title="Ինկասացիա"> </container-top> 
                    <div class="infos infos_margin">
                        <info-card
                            id='inc_count'
                            title="Ինկասացիաների քանակ"
                            value="${encashmentData.total_encashments}"
                            icon="icon icon-box"
                            show-border="true">
                        </info-card>
                        <info-card
                            id='inc_amount'
                            title="Լիցքավորված գումար"
                            value="${encashmentData.total_added_amount}"
                            value-currency="֏"
                            value-color="color-blue"
                            icon="icon icon-arrow-up-right"
                            show-border="true">
                        </info-card>
                        <info-card
                            id='inc_collected'
                            title="Ապալիցքավորված գումար"
                            value="${encashmentData.total_collected_amount}"
                            value-currency="֏"
                            value-color="color-green"
                            icon="icon icon-arrow-down-left"
                            show-border="true">
                        </info-card>                        
                        <info-card
                            id='inc_empty'
                            title="Երեկ դատարկ բանկոմատներ"
                            value="${encashmentData.yesterday_marked_as_empty}"
                            value-color="color-red"
                            icon="icon icon-box"
                            message="${this.commentsData.length}"
                            messages-data='${encode(this.commentsData)}'
                            show-border="true">
                        </info-card>
                    </div>
                    <chart-component
                        id="line-chart-transit"
                        api-url="/dashboard/encashments-in-days"
                        chart-type="line"
                        chart-data='${JSON.stringify(encashmentsDaily || {})}'
                        ${this.attrIf("city", this.state.selectedCity)}
                        ${this.attrIf("region", this.state.selectedRegion)}
                        ></chart-component>
                </div>
            </div>
        </div>
        <div class="row">
            <div class="column sm-6">
                <div class="container">
                    <container-top icon="icon-trello" title="Բանկոմատի ցանցի արտադրողականություն"> </container-top>
                    <div class="infos infos_margin">
                        <info-card
                            title="Աշխատաժամանակ"
                            id= 'atm_working_percent'
                            value="${atmWorkHours.working_percent}"
                            icon="icon icon-clock"
                            show-border="true">
                        </info-card>
                        <info-card
                            title="Պարապուրդ"
                            id= 'atm_non_working_percent'
                            value="${atmWorkHours.non_working_percent}"
                            icon="icon icon-clock"
                            show-border="true">
                        </info-card>
                    </div>
                    <chart-component
                        id="worktime-bar-chart"
                        api-url="/dashboard/atm-worktime-in-days"
                        chart-data='${JSON.stringify(atmPrductivityDaily || {})}'
                        chart-type="bar"
                        grouped
                        ${this.attrIf("city", this.state.selectedCity)}
                        ${this.attrIf("region", this.state.selectedRegion)}></chart-component>
                </div>
            </div>
        </div>
            `;
    }
}

customElements.define("atms-dashboard", AtmsDashboard);
