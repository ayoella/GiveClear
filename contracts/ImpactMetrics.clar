;; ImpactMetrics.clar
;; Sophisticated smart contract for managing verifiable impact metrics in a transparent donation platform.
;; Features include: multi-metric support per campaign, oracle-based verification, update history,
;; access controls for admins and oracles, pause functionality, and detailed error handling.
;; Integrates with external oracles for off-chain data verification.
;; Designed to be robust against invalid updates and ensure data integrity.

;; Constants
(define-constant ERR-UNAUTHORIZED u100)
(define-constant ERR-PAUSED u101)
(define-constant ERR-INVALID-CAMPAIGN u102)
(define-constant ERR-INVALID-METRIC u103)
(define-constant ERR-INVALID-VALUE u104)
(define-constant ERR-ALREADY-VERIFIED u105)
(define-constant ERR-NOT-ORACLE u106)
(define-constant ERR-METRIC-EXISTS u107)
(define-constant ERR-INVALID-DESCRIPTION u108)
(define-constant ERR-HISTORY-LIMIT u109)
(define-constant ERR-INVALID-OWNER u110)
(define-constant ERR-CONTRACT-PAUSED u111)

(define-constant MAX-DESCRIPTION-LEN u500)
(define-constant MAX-HISTORY-ENTRIES u50) ;; Limit history to prevent unbounded growth

;; Data Variables
(define-data-var contract-admin principal tx-sender)
(define-data-var contract-paused bool false)
(define-data-var metric-counter uint u0)

;; Data Maps
(define-map campaigns
  { campaign-id: uint }
  {
    owner: principal,
    created-at: uint,
    active: bool,
    description: (string-utf8 200)
  }
)

(define-map metrics
  { campaign-id: uint, metric-id: uint }
  {
    metric-type: (string-utf8 50), ;; e.g., "lives-saved", "meals-provided"
    current-value: uint,
    last-updated: uint,
    verified: bool,
    verifier: (optional principal),
    description: (string-utf8 100)
  }
)

(define-map metric-history
  { campaign-id: uint, metric-id: uint, update-id: uint }
  {
    value: uint,
    timestamp: uint,
    verifier: principal,
    notes: (string-utf8 200)
  }
)

(define-map oracles principal bool)

(define-map admins principal bool)

(define-map metric-update-counters
  { campaign-id: uint, metric-id: uint }
  uint
)

;; Private Functions
(define-private (is-admin (caller principal))
  (or (is-eq caller (var-get contract-admin))
      (default-to false (map-get? admins caller)))
)

(define-private (is-oracle (caller principal))
  (default-to false (map-get? oracles caller))
)

(define-private (is-campaign-owner (campaign-id uint) (caller principal))
  (match (map-get? campaigns {campaign-id: campaign-id})
    campaign (is-eq (get owner campaign) caller)
    false
  )
)

(define-private (check-paused)
  (if (var-get contract-paused)
    (err ERR-PAUSED)
    (ok true)
  )
)

;; Public Functions

;; Admin Management
(define-public (set-admin (new-admin principal))
  (begin
    (asserts! (is-eq tx-sender (var-get contract-admin)) (err ERR-UNAUTHORIZED))
    (ok (var-set contract-admin new-admin))
  )
)

(define-public (add-admin (new-admin principal))
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (asserts! (not (default-to false (map-get? admins new-admin))) (err ERR-ALREADY-VERIFIED)) ;; Reuse error for "already added"
    (ok (map-set admins new-admin true))
  )
)

(define-public (remove-admin (admin principal))
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (asserts! (not (is-eq admin (var-get contract-admin))) (err ERR-INVALID-OWNER))
    (ok (map-delete admins admin))
  )
)

;; Pause Controls
(define-public (pause-contract)
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (ok (var-set contract-paused true))
  )
)

(define-public (unpause-contract)
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (ok (var-set contract-paused false))
  )
)

;; Oracle Management
(define-public (add-oracle (oracle principal))
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (try! (check-paused))
    (asserts! (not (is-oracle oracle)) (err ERR-ALREADY-VERIFIED))
    (ok (map-set oracles oracle true))
  )
)

(define-public (remove-oracle (oracle principal))
  (begin
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (try! (check-paused))
    (ok (map-delete oracles oracle))
  )
)

;; Campaign Management
(define-public (create-campaign (description (string-utf8 200)))
  (begin
    (try! (check-paused))
    (let ((campaign-id (+ (var-get metric-counter) u1)))
      (var-set metric-counter campaign-id)
      (map-set campaigns
        {campaign-id: campaign-id}
        {
          owner: tx-sender,
          created-at: block-height,
          active: true,
          description: description
        }
      )
      (ok campaign-id)
    )
  )
)

(define-public (deactivate-campaign (campaign-id uint))
  (begin
    (try! (check-paused))
    (asserts! (is-campaign-owner campaign-id tx-sender) (err ERR-UNAUTHORIZED))
    (match (map-get? campaigns {campaign-id: campaign-id})
      campaign (ok (map-set campaigns {campaign-id: campaign-id} (merge campaign {active: false})))
      (err ERR-INVALID-CAMPAIGN)
    )
  )
)

;; Metric Management
(define-public (add-metric (campaign-id uint) (metric-type (string-utf8 50)) (initial-value uint) (description (string-utf8 100)))
  (begin
    (try! (check-paused))
    (asserts! (is-campaign-owner campaign-id tx-sender) (err ERR-UNAUTHORIZED))
    (asserts! (> (len description) u0) (err ERR-INVALID-DESCRIPTION))
    (match (map-get? campaigns {campaign-id: campaign-id})
      campaign (asserts! (get active campaign) (err ERR-INVALID-CAMPAIGN))
      (err ERR-INVALID-CAMPAIGN)
    )
    (let ((metric-id (+ (default-to u0 (map-get? metric-update-counters {campaign-id: campaign-id, metric-id: u0})) u1))) ;; Using a dummy metric-id for counter
      (map-set metric-update-counters {campaign-id: campaign-id, metric-id: u0} metric-id) ;; Repurpose for metric counter per campaign
      (asserts! (is-none (map-get? metrics {campaign-id: campaign-id, metric-id: metric-id})) (err ERR-METRIC-EXISTS))
      (map-set metrics
        {campaign-id: campaign-id, metric-id: metric-id}
        {
          metric-type: metric-type,
          current-value: initial-value,
          last-updated: block-height,
          verified: false,
          verifier: none,
          description: description
        }
      )
      ;; Add initial history
      (map-set metric-history
        {campaign-id: campaign-id, metric-id: metric-id, update-id: u1}
        {
          value: initial-value,
          timestamp: block-height,
          verifier: tx-sender,
          notes: u"Initial metric creation"
        }
      )
      (map-set metric-update-counters {campaign-id: campaign-id, metric-id: metric-id} u1)
      (ok metric-id)
    )
  )
)

(define-public (update-metric (campaign-id uint) (metric-id uint) (new-value uint) (notes (string-utf8 200)))
  (begin
    (try! (check-paused))
    (asserts! (is-oracle tx-sender) (err ERR-NOT-ORACLE))
    (asserts! (> new-value u0) (err ERR-INVALID-VALUE)) ;; Example validation
    (match (map-get? metrics {campaign-id: campaign-id, metric-id: metric-id})
      metric (begin
        (asserts! (not (get verified metric)) (err ERR-ALREADY-VERIFIED))
        (let ((update-counter (+ (default-to u0 (map-get? metric-update-counters {campaign-id: campaign-id, metric-id: metric-id})) u1)))
          (asserts! (<= update-counter MAX-HISTORY-ENTRIES) (err ERR-HISTORY-LIMIT))
          (map-set metric-update-counters {campaign-id: campaign-id, metric-id: metric-id} update-counter)
          (map-set metric-history
            {campaign-id: campaign-id, metric-id: metric-id, update-id: update-counter}
            {
              value: new-value,
              timestamp: block-height,
              verifier: tx-sender,
              notes: notes
            }
          )
          (map-set metrics {campaign-id: campaign-id, metric-id: metric-id}
            (merge metric {
              current-value: new-value,
              last-updated: block-height,
              verified: true,
              verifier: (some tx-sender)
            })
          )
          (ok true)
        )
      )
      (err ERR-INVALID-METRIC)
    )
  )
)

(define-public (unverify-metric (campaign-id uint) (metric-id uint))
  (begin
    (try! (check-paused))
    (asserts! (is-admin tx-sender) (err ERR-UNAUTHORIZED))
    (match (map-get? metrics {campaign-id: campaign-id, metric-id: metric-id})
      metric (ok (map-set metrics {campaign-id: campaign-id, metric-id: metric-id}
        (merge metric {verified: false, verifier: none})))
      (err ERR-INVALID-METRIC)
    )
  )
)

;; Read-Only Functions
(define-read-only (get-campaign (campaign-id uint))
  (map-get? campaigns {campaign-id: campaign-id})
)

(define-read-only (get-metric (campaign-id uint) (metric-id uint))
  (map-get? metrics {campaign-id: campaign-id, metric-id: metric-id})
)

(define-read-only (get-metric-history (campaign-id uint) (metric-id uint) (update-id uint))
  (map-get? metric-history {campaign-id: campaign-id, metric-id: metric-id, update-id: update-id})
)

(define-read-only (get-update-counter (campaign-id uint) (metric-id uint))
  (default-to u0 (map-get? metric-update-counters {campaign-id: campaign-id, metric-id: metric-id}))
)

(define-read-only (is-contract-paused)
  (var-get contract-paused)
)

(define-read-only (get-admin)
  (var-get contract-admin)
)

(define-read-only (check-is-admin (account principal))
  (is-admin account)
)

(define-read-only (check-is-oracle (account principal))
  (is-oracle account)
)

(define-read-only (get-metric-counter)
  (var-get metric-counter)
)

;; Initialize admin
(map-set admins tx-sender true)