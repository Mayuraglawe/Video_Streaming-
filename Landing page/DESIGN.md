---
name: Obsidian Cinema
colors:
  surface: '#131313'
  surface-dim: '#131313'
  surface-bright: '#3a3939'
  surface-container-lowest: '#0e0e0e'
  surface-container-low: '#1c1b1b'
  surface-container: '#201f1f'
  surface-container-high: '#2a2a2a'
  surface-container-highest: '#353534'
  on-surface: '#e5e2e1'
  on-surface-variant: '#d4c0d7'
  inverse-surface: '#e5e2e1'
  inverse-on-surface: '#313030'
  outline: '#9d8ba0'
  outline-variant: '#514255'
  surface-tint: '#ecb2ff'
  primary: '#ecb2ff'
  on-primary: '#520071'
  primary-container: '#bd00ff'
  on-primary-container: '#ffffff'
  inverse-primary: '#9900cf'
  secondary: '#d3fbff'
  on-secondary: '#00363a'
  secondary-container: '#00eefc'
  on-secondary-container: '#00686f'
  tertiary: '#c8c6c5'
  on-tertiary: '#313030'
  tertiary-container: '#777575'
  on-tertiary-container: '#fcffff'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#f8d8ff'
  primary-fixed-dim: '#ecb2ff'
  on-primary-fixed: '#320047'
  on-primary-fixed-variant: '#74009f'
  secondary-fixed: '#7df4ff'
  secondary-fixed-dim: '#00dbe9'
  on-secondary-fixed: '#002022'
  on-secondary-fixed-variant: '#004f54'
  tertiary-fixed: '#e5e2e1'
  tertiary-fixed-dim: '#c8c6c5'
  on-tertiary-fixed: '#1c1b1b'
  on-tertiary-fixed-variant: '#474646'
  background: '#131313'
  on-background: '#e5e2e1'
  surface-variant: '#353534'
typography:
  display-lg:
    fontFamily: Montserrat
    fontSize: 72px
    fontWeight: '800'
    lineHeight: 80px
    letterSpacing: -0.04em
  headline-lg:
    fontFamily: Montserrat
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Montserrat
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 40px
  headline-md:
    fontFamily: Montserrat
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
  body-lg:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.05em
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '500'
    lineHeight: 16px
    letterSpacing: 0.1em
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 8px
  container-max: 1440px
  gutter: 24px
  margin-desktop: 64px
  margin-mobile: 20px
  stack-sm: 12px
  stack-md: 24px
  stack-lg: 48px
---

## Brand & Style

This design system is built for high-end cinematic immersion, targeting an audience that values premium content and a theater-like digital experience. The brand personality is sophisticated, mysterious, and high-energy.

The visual style combines **Minimalism** with **Glassmorphism** and **Tactile** depth. The UI should feel like a dark room where the content is the only light source. We utilize "cinematic lighting"—subtle radial gradients and colored glows—to draw the eye toward primary actions. Layers use frosted glass effects to maintain a sense of depth and transparency, ensuring the interface never feels "flat" or static.

## Colors

The palette is anchored in **Deep Obsidian (#050505)** for base backgrounds to achieve true-black depth on OLED screens. **Charcoal (#121212)** is used for surface containers to provide a subtle lift from the background.

The primary accent is **Electric Purple (#BD00FF)**, used for high-impact calls to action and active states. **Neon Cyan (#00F0FF)** serves as a secondary accent for secondary interactive elements, progress bars, and metadata highlights. 

All interactive states should leverage these neon accents against the dark background to create a "glowing" effect. Use high-saturation variants of these colors for hover states to simulate increased luminosity.

## Typography

The typography system relies on a high-contrast pairing between **Montserrat** for headings and **Inter** for functional text. 

Headlines use heavy weights (700-800) and tight letter-spacing to mirror movie poster aesthetics. Display sizes are reserved for hero sections and title treatments. **Inter** provides maximum legibility for synopsis text, metadata, and settings. All labels should be uppercase with slightly increased letter spacing to enhance the "technical/modern" feel of the platform.

## Layout & Spacing

This design system utilizes a **Fluid Grid** model with a maximum content width of 1440px. The layout is built on an 8px base unit.

- **Desktop:** 12-column grid with 24px gutters and 64px side margins. 
- **Tablet:** 8-column grid with 20px gutters and 40px side margins.
- **Mobile:** 4-column grid with 16px gutters and 20px side margins.

Horizontal carousels are a core layout pattern; these should "bleed" off the edge of the screen on mobile to indicate scrollability. Vertical spacing should be generous to maintain the premium, editorial feel—use `stack-lg` between distinct content sections.

## Elevation & Depth

Depth is established through three specific techniques:

1.  **Tonal Layering:** The further "back" an element is, the darker it is. Base is #050505, floating cards are #121212.
2.  **Glassmorphism:** Overlays (modals, navigation bars, and dropdowns) use a background blur of 20px-40px with a 10% white border-stroke to define the edge.
3.  **Cinematic Shadows:** Shadows are not just black; they are "ambient." Use large, soft blurs (e.g., 40px) with very low opacity, occasionally tinted with the primary accent color (#BD00FF) when an element is active or focused to simulate a neon underglow.

## Shapes

The shape language is "Soft" yet precise. Elements use a 0.25rem (4px) base radius for small components like tags and checkboxes, while larger content cards and buttons use 0.5rem (8px). 

This sharp-but-not-jagged approach maintains a professional, high-tech aesthetic without the "playfulness" of highly rounded corners. Hero banners and main call-to-action buttons may occasionally use 0.75rem (12px) to stand out, but never fully pill-shaped.

## Components

### Buttons
- **Primary:** Solid Electric Purple (#BD00FF) with white text. High-contrast, sharp 4px corners. On hover, apply a 15px outer glow of the same color.
- **Secondary:** Transparent background with a 2px Neon Cyan (#00F0FF) border. 
- **Glass:** Semi-transparent white (10%) with 20px backdrop-blur. Used for "More Info" or secondary actions on top of imagery.

### Cards (Media)
Media cards use a 16:9 or 2:3 aspect ratio. On hover, the card scales by 1.05x, the border-stroke illuminates with a subtle cyan gradient, and a play icon appears centered using a glassmorphic background.

### Input Fields
Dark backgrounds (#121212) with a 1px border. The border transitions from charcoal to Electric Purple upon focus. Placeholder text is low-contrast grey.

### FAQ Accordions
Sleek, borderless rows with a 1px charcoal separator. The expansion icon is a simple chevron that rotates 180 degrees. The expanded container uses a subtle vertical gradient from #121212 to #050505.

### Navigation Bar
Pinned to the top with a heavy backdrop-blur (60px) and a 10% opacity white bottom-border. Icons are thin-stroke (1.5pt) and transition to the primary accent color when active.