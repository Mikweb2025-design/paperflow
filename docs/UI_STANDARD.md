# Paperflow UI standard

This standard applies to every Paperflow frontend, including the Nextcloud app, administration, standalone phone scanner, dialogs, and responsive layouts. All contributors and AI agents must use it when designing or changing an interface. Existing screens may differ; their presence does not establish an exception. This document sets the target, not a claim that the current UI already complies.

## Foundation

- Follow Nextcloud's design and accessibility guidance and use its supported components and theme variables where appropriate and available. Paperflow currently uses plain JavaScript; this standard does not require a Vue rewrite. The standalone scanner must have matching fallback values where Nextcloud theme variables are unavailable.
- Keep Paperflow recognisable across its frontends. Share reusable styles, tokens and icon definitions where practical instead of creating independent rules for each screen. Respect light, dark and high-contrast modes where supported, and ensure text and controls remain legible against their actual backgrounds.
- Keep each screen calm and focused. Give its main content adequate space and make the next action clear. Do not remove existing functionality to simplify a layout; make less frequent actions discoverable in a labelled menu or disclosure.

## Controls

- **Ordinary action buttons:** use Paperflow's established capsule shape: rectangular with fully rounded ends. Primary and secondary buttons share the same shape, typography, spacing and minimum touch target; colour and emphasis communicate their role. Use one prominent primary action per screen where practical. Do not style destructive actions as positive primary actions.
- **Icons and text:** use a consistent icon family, size and line weight. Pair actions with an icon and a short, translated label wherever space permits. Compact tools may put the label beneath the icon, consistently within the same toolbar. Icon-only controls are reserved for well-understood, space-constrained actions and must have an accessible name; a tooltip alone is insufficient on touch devices. Do not use different icons for the same action without a clear reason.
- **Camera shutter:** a circular shutter is an intentional exception because it is a familiar camera control. This exception does not apply to ordinary actions such as Done or Add page.
- **Menus and secondary functions:** use an explicitly labelled control such as “More” to open related actions. Group and order entries by purpose; give each an understandable label and icon. Show toggles as toggles and use navigation indicators only for entries that open another view. Menus must be usable by touch and keyboard and provide an obvious way to close or return.
- **States and accessibility:** provide clear focus, selected, disabled, loading, success and error states where relevant. Support keyboard navigation and screen readers; do not rely on colour alone. Controls need sufficient contrast and comfortable touch targets. Preserve user input and make errors and recovery understandable.
- **Language:** use existing translation mechanisms for user-facing text. Keep equivalent controls consistently named across screens and provide all supported languages.

## Layout and verification

- Design for the actual available screen size and safe areas. Check that long translations, small screens, landscape orientation, zoom and large text do not hide or overlap content or actions. Keep the primary action and recovery options reachable.
- Preserve the existing behaviour and access to functions when reorganising a screen. Include the project's required automated feature and regression tests, then verify the affected views in a real browser at relevant sizes. For camera, touch gestures and installation flows, identify any physical-device checks that remain outstanding.
- Label generated mockups as proposals. They are not evidence of the implemented interface; use screenshots of the running application when comparing implementation with a design.

## Follow-up: review every Paperflow screen

This is a pending, separate piece of work. Review the complete Paperflow UI page by page against this standard, beginning with Paperflow's own existing screens. Include the standalone scanner and its camera, page review, crop, OCR, warnings and completion states; app and admin pages; dialogs, menus, empty/loading/error states; and mobile and desktop layouts. Inventory each view and its functions, record differences and usability concerns, and distinguish implemented behaviour from design proposals. Challenge whether each screen and its workflow are understandable, not just whether the buttons match. Report priorities and recommended changes before treating the review as implementation work. This document does not record that the review has been performed.

References: [Nextcloud component guidelines](https://docs.nextcloud.com/server/stable/developer_manual/design/components.html) and [Nextcloud design guidance](https://nextcloud.com/design/).
