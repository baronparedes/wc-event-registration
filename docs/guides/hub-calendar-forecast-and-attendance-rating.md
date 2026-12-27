# Hub Calendar Forecast & Volunteer Attendance Rating Guide

This document details the calculations, confidence forecasting models, avatar border color ratings, and CSV export rules powering the **Hub Calendar Service Schedules** (`/admin/hub-calendar`) and volunteer attendance indicators across the application.

---

## 1. Overview & Architecture

The Hub Calendar provides administrative teams with visibility into upcoming Sunday volunteer assignments, milestones (birthdays & anniversaries), and expected service attendance.

To help service coordinators plan realistically for upcoming Sundays, the system computes:

1. **Attendance Rating Scores & Avatar Borders**: Visual ring indicators based on historical attendance fidelity.
2. **Turnup Rate & Slot Confidence Forecasts**: Mathematical turnup expectation per Sunday time slot (`9AM`, `12NN`, `3PM`).
3. **Volunteer Attendance Segmentation**: Categorization of scheduled volunteers into **Regular**, **Occasional**, **Infrequent**, or **Excused**.
4. **Curated CSV Export**: Schedule exports containing volunteer contact and confidence tier data without exposing raw internal scores.

```
┌────────────────────────────────────────────────────────────────────────┐
│               Hub Calendar Service Schedules View                      │
│                  (/admin/hub-calendar)                                 │
│  - Sunday Schedule Matrix (9AM | 12NN | 3PM)                           │
│  - Slot Confidence Forecast Banner (Expected turnup & breakdown)       │
│  - Interactive Filter Badges: All | Regular | Occasional | Infrequent | Excused│
│  - Volunteer Schedule List with Attendance Avatar Borders              │
│  - CSV Export (service-schedules-YYYY-MM-DD.csv)                       │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│     Domain Hooks & APIs                                                │
│  - useSundayServiceSchedulesQuery: Sunday schedules & excused lookup   │
│  - getMemberAttendanceStatsMap: YTD attendance & turnup metrics        │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                    ┌───────────────┴───────────────┐
                    ▼                               ▼
       ┌────────────────────────┐      ┌────────────────────────┐
       │   Attendance Scores    │      │  Slot Confidence Model │
       │  - Point computation   │      │  - Expected turnup (E) │
       │  - Avatar ring colors  │      │  - Active pool ratio   │
       └────────────────────────┘      └────────────────────────┘
```

---

## 2. Attendance Rating Score & Avatar Border Colors

Volunteer avatar border rings visually indicate recent service fidelity throughout the Hub Calendar and member profiles.

### Point Computation Formula

The attendance rating score uses the unified service commitment scoring model (defined in `src/lib/domain/services/service-commitment-scoring.ts` and documented in [Commitment Dashboard Computation Guide](commitment-dashboard-computation.md)), with default weights configurable via `app_settings` (`/admin/settings/system` → **Scoring & Leave Policy**):

$$\text{Attendance Score} = (w_{\text{attended}} \times \text{Attended}) - (w_{\text{absence}} \times \text{Unexcused Absences}) - (w_{\text{excused}} \times \text{Excused Absences}) + (w_{\text{wi}} \times \text{Walk-in 9AM/3PM}) + (w_{\text{5th}} \times \text{Walk-in 5th Sunday})$$

| Service Status           | Default Weight | Notes                                                            |
| :----------------------- | :------------- | :--------------------------------------------------------------- |
| **Attended Commitment**  | `+1.0`         | Scheduled and checked in                                         |
| **Unexcused Absence**    | `-1.0`         | Scheduled commitment with no check-in and no approved excuse     |
| **Excused Absence**      | `-0.5`         | Approved excuse or long leave submitted for the scheduled Sunday |
| **Walk-in (9AM / 3PM)**  | `+0.5`         | Walk-in service support on 9AM or 3PM slots                      |
| **Walk-in (5th Sunday)** | `+1.0`         | Walk-in service support on a 5th Sunday                          |

### Avatar Border Ring Color Thresholds

The avatar rings in the volunteer schedule view map directly to the volunteer's **Turnup Rate Confidence Tier** (thresholds configurable via `forecast_confidence_thresholds` in `public.app_settings`, defaults shown below):

| Turnup Rate Range                        | Confidence Tier    | Ring Class                       | Visual Indication                              |
| :--------------------------------------- | :----------------- | :------------------------------- | :--------------------------------------------- |
| **$\text{Turnup Rate} \ge 70\%$**        | **Regular**        | `ring-emerald-500`               | Regular attendance pattern ($\ge 70\%$ turnup) |
| **$40\% \le \text{Turnup Rate} < 70\%$** | **Occasional**     | `ring-amber-500`                 | Occasional attendance ($40\% - 69\%$ turnup)   |
| **$\text{Turnup Rate} < 40\%$**          | **Infrequent**     | `ring-rose-500` / `ring-red-600` | Lower attendance frequency ($< 40\%$ turnup)   |
| _Excused / No history_                   | **Default / None** | `ring-none`                      | Neutral baseline                               |

---

## 3. Sunday Service Forecast & Confidence Calculations

On any upcoming Sunday, the number of volunteers committed does not always match actual physical attendance. The Hub Calendar provides an automated statistical projection of realistic turnup.

### Definitions

For a given time slot ($S \in \{\text{9AM}, \text{12NN}, \text{3PM}\}$):

- $N_{\text{total}}$: Total number of volunteers scheduled for slot $S$.
- $N_{\text{excused}}$: Number of volunteers with confirmed excused requests for slot $S$.
- $N_{\text{active}} = N_{\text{total}} - N_{\text{excused}}$: Active volunteer pool expected to serve.
- $\text{TurnupRate}_i$: Historical attendance fidelity ratio of volunteer $i$ ($\text{attended} / \max(1, \text{committed} - \text{excused})$, default $0.80$ if no prior history).

### Expected Turnup Computation

The mathematical expectation ($E$) of turnup for the slot is the sum of individual historical probabilities among non-excused volunteers:

$$E = \sum_{i \in \text{Active Pool}} \text{TurnupRate}_i$$

$$\text{Expected Turnup \%} = \begin{cases} \mathrm{round}\left(\frac{E}{N_{\text{active}}} \times 100\right)\% & \text{if } N_{\text{active}} > 0 \\ 0\% & \text{if } N_{\text{active}} = 0 \end{cases}$$

### Individual Volunteer Confidence Tiers

Every volunteer scheduled in the slot is classified into one of four mutually exclusive confidence tiers:

| Tier           | Criteria                                            | Meaning & Action                                                                      |
| :------------- | :-------------------------------------------------- | :------------------------------------------------------------------------------------ |
| **Regular**    | Non-excused AND $\text{TurnupRate} \ge 70\%$        | Regular attendance pattern; very likely to turn up.                                   |
| **Occasional** | Non-excused AND $40\% \le \text{TurnupRate} < 70\%$ | Occasional attendance pattern; may occasionally miss.                                 |
| **Infrequent** | Non-excused AND $\text{TurnupRate} < 40\%$          | Infrequent historical attendance; coordinator may want to check in or prepare backup. |
| **Excused**    | Formally excused for that date & time slot          | Not expected to serve; excluded from turnup expectation calculations.                 |

---

## 4. Volunteer Staffing Needs & Deficit Modeling

To help ministry coordinators determine if additional volunteers must be recruited or assigned for an upcoming Sunday, the system provides a **Volunteer Staffing Forecast & Deficit Model**.

### Default Role Quotas (Per Time Slot)

Standard default target quantities are defined per service slot (`9AM`, `12NN`, `3PM`):

- **Usher**: `25`
- **Backroom Support**: `10`
- **Prayer Coach**: `50`
- **IMT Support**: `4`
- **VMT Support**: `2`

Coordinators can customize target quotas individually per service slot (`9:00 AM`, `12:00 NN`, `3:00 PM`) and adjust confidence thresholds via the two-tab **Targets** configuration modal (`VolunteerStaffingTargetsModal.tsx`). Configurations are persisted system-wide in `public.app_settings` (`service_staffing_targets` and `forecast_confidence_thresholds`). In the **All Sunday Slots** view, targets and expectations are automatically aggregated across all three slots.

### Realistic Deficit Formula

For each volunteer role $R$ and slot $S$:

$$\text{Expected Turnup}_{R, S} = \sum_{i \in \text{Role } R \text{ Active Pool for Slot } S} \text{TurnupRate}_i$$

$$\text{Volunteers Still Needed}_{R, S} = \max(0, \text{Target Quota}_{R, S} - \mathrm{round}(\text{Expected Turnup}_{R, S}))$$

$$\text{Fulfillment \%}_{R, S} = \min\left(100\%, \mathrm{round}\left(\frac{\text{Expected Turnup}_{R, S}}{\text{Target Quota}_{R, S}} \times 100\right)\right)$$

Coordinators can toggle between viewing the **Active Slot** breakdown or the aggregated **All Sunday Slots** view.

---

## 5. Interactive UI, Recruitments & Notifications

In the Hub Calendar's `SelectedDateDetails` view and `SlotConfidenceForecastBanner`:

1. **Clean Calendar Grid Cells**:
   - Monthly and weekly calendar date cells render clean, uncluttered volunteer avatars without rating rings to keep the month overview readable.
2. **Slot Forecast Banner**:
   - Renders a prominent card for the selected time slot showing:
     - Projected turnup: `~X of Y expected (Z%)`
     - Interactive filter pills: `All (Y)`, `Regular (R)`, `Occasional (O)`, `Infrequent (I)`, `Excused (E)`
3. **Interactive Tier Filtering**:
   - Clicking any confidence tier pill filters the volunteer schedule list to inspect specific volunteer cohorts.
   - Re-clicking the active pill or clicking `All` resets the filter.
4. **Selected Date Volunteer Cards**:
   - In the selected date details drawer/panel, each volunteer card displays their avatar with the attendance rating ring, role, category, and an inline confidence badge (`Regular`, `Occasional`, `Infrequent`, or `Excused`).
5. **OIC Forecast Notification Dispatch**:
   - Authorized admins can manually dispatch the upcoming Sunday staffing forecast (email + push with neutral `Regular`/`Occasional`/`Infrequent` labels and color legend) via **Send Forecast** (`cron-upcoming-sunday-forecast`).
6. **Scheduled Recruitments Integration**:
   - Users with `canReviewRecruitment` or `canManageRecruitment` see scheduled recruitment sessions (interviews, orientations, observations, evaluations, onboarding) on calendar cells and in `DateRecruitmentsSection`, with click-to-open applicant detail dialogs, **Print All** applicant info sheets, and a **Send Reminders** manual trigger (`cron-upcoming-recruitment-reminders`, `canManageRecruitment`).

---

## 6. Sunday Schedules CSV Export

Coordinators can export Sunday service rosters via the **Export Schedules CSV** button.

### Export Format & Filename

- **Filename**: `service-schedules-YYYY-MM-DD.csv`
- **Sorting**: Ordered chronologically by Time Slot (`9:00 AM` $\rightarrow$ `12:00 NN` $\rightarrow$ `3:00 PM`), then alphabetically by member `full_name`.

### Export Columns

```csv
Time Slot,Member ID,Full Name,Nickname,Role,Category,Confidence Level,Turnup Rate,Email,Phone,Excused,Excused Reason
```

| Column             | Description                    | Example Value                                       |
| :----------------- | :----------------------------- | :-------------------------------------------------- |
| `Time Slot`        | Formatted service time         | `9:00 AM`                                           |
| `Member ID`        | Unique member identifier       | `MEM-1042`                                          |
| `Full Name`        | Full legal / registered name   | `John Doe`                                          |
| `Nickname`         | Preferred moniker              | `JD`                                                |
| `Role`             | Assigned volunteer role        | `Usher`                                             |
| `Category`         | Volunteer demographic category | `adult`                                             |
| `Confidence Level` | Attendance segmentation tier   | `Regular` / `Occasional` / `Infrequent` / `Excused` |
| `Turnup Rate`      | Percentage turnup rate         | `85%` (or `0%` if excused)                          |
| `Email`            | Volunteer contact email        | `john.doe@example.com`                              |
| `Phone`            | Contact phone number           | `0917-123-4567`                                     |
| `Excused`          | Excused indicator              | `Yes` / `No`                                        |
| `Excused Reason`   | Excuse rationale if submitted  | `"Out of town business trip"`                       |

### Data Privacy & Internal Score Exclusion Policy

> [!IMPORTANT]
> The numerical **Attendance Score** (e.g., `8.5`, `-2.0`) is an **internal metric** used strictly for UI avatar rings and aggregate calculations. It is **never** included in exported CSV rosters shared with external teams or ministry volunteers.

---

## 7. Walk-in Volunteer Recommendations & Direct Outreach

When the Volunteer Staffing Modeler identifies a volunteer deficit for an upcoming Sunday service slot, ministry coordinators can instantly view and recruit reliable substitute walk-in volunteers.

### Single Entry Point Workflow

To preserve a clean, uncluttered user interface and prevent notification fatigue:

- Walk-in recommendations are accessed **exclusively** from the staffing modeler's deficit card via the **"View Recommendations"** button.
- Individual volunteer cards display only their schedule and excuse badges (`Excused`, `On Leave`, `Pending Leave`), avoiding redundant inline trigger buttons.

### Candidate Matching & Tier Fallback Pipeline

The candidate discovery pipeline ([`findStandInCandidates`](../../src/lib/domain/hub-calendar/standIn.ts)) filters active volunteers from the organization roster:

1. **Role Matching**: Matches the target volunteer role (e.g., `Usher`, `Prayer Coach`).
2. **Availability**: Excludes volunteers with existing service commitments or approved leaves on the target Sunday slot.
3. **Fidelity-First Quota Fulfillment**: Prioritizes `Regular` tier candidates ($\ge 70\%$ historical turnup rate). If the available regular pool is smaller than the required quota, it automatically supplements with `Occasional` tier candidates ($\ge 40\%$ turnup) to provide sufficient candidates.

### Privacy-Preserving AI Evaluation

The Edge Function ([`recommend-stand-in`](../../supabase/functions/recommend-stand-in/)):

- **Zero PII**: Members are tokenized as anonymous IDs (`USR_001`, `USR_002`) with only turnup rate, attendance rating, and tier passed to Gemini.
- **Dynamic Deficit Ranking**: Evaluates and ranks candidates up to the coordinator's requested `neededCount`.
- **Personalized Outreach Drafts**: Generates context-aware invitation messages tailored to the service slot and role.

### Client-Side Caching & Fast Reopen

- **10-Minute Stale Time**: Powered by TanStack React Query ([`useRecommendStandInQuery`](../../src/hooks/domain/hub-calendar/useRecommendStandInQuery.ts)). Reopening the modal or stepping back and forth between deficit quotas renders **instantly** from memory with zero network spinners or AI re-invocations.
- **Manual Refresh**: A **Refresh** button in the modal header allows coordinators to explicitly bypass the cache and trigger a fresh evaluation at any time.

### Multi-Candidate Selection & Multi-Channel Outreach

Inside the **Walk-in Recommendations** modal:

- **Interactive Quota Stepper**: Coordinators can adjust needed spots (`1` to `15`) with `[- / +]`.
- **Selection Shortcuts**: "Select All", "Select Top N", and individual candidate checkboxes with real-time selection counts.
- **Channel Switching**: Easily toggle between **Viber**, **SMS**, and **Email** channels using standard UI button groups.
- **1-Click Dispatch**: Direct action buttons launch native deep links (`viber://`, `sms:`, `mailto:`) with pre-filled personalized invite templates.
- **Bulk Operations**: One-click actions to "Copy All Messages", "Copy Numbers" / "Copy Email List", and "Copy Template".
