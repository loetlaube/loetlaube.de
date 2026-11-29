# Lötlaube Design

The Lötlaube website uses the [avatar](assets/Loetlaube-avatar.svg) as its favicon.

The core design idea of the website is that the viewport always shows an area of a PCB.
The PCB is generated algorithmically, but also deterministically.
There is a dedicated sub-system for laying it out in a physically sensible way.
Layouts may change when content changes, and may take liberties with physical space: traces leaving near each other can lead to areas that would otherwise overlap.
Visitors navigate the board by selecting interactive elements rather than panning or zooming freely.
The PCB's ground backdrop is a regular dot grid pattern, with the dots being barely visible but a first step towards a visually interesting "lively" design.

Elements on the PCB can be:

- Traces
- Solder pad groups, e.g. for power terminals or for receiving ICs
- Vias and larger drill holes
- ICs
- Diodes
- Resistors
- Capacitors
- Transistors / Mosfets

The main theme of the website uses white as the PCB base color with gray traces and black component outlines.
A dark theme is also available where the board is black, outlines are white, but IC bodies remain filled in black.
The accent color is a variation of the same green appearing in the avatar and wordmark.

A breadcrumb path is displayed at the bottom left.

A persistent tools trigger uses an icon and, where space allows, a label.
It opens a glassy tools layer with search, language and theme controls while the PCB zooms out and blurs.
Search results appear in this layer; category filters can be considered later.

All texts should be rendered in a font that is reminiscent of classic PCB silk screens.
The [Lötlaube wordmark](assets/loetlaube-wordmark.html) already embeds two fonts.
However, these fonts must exist in the repo as standalone, unaltered files as well for better traceability and attribution.

The main page has the Lötlaube wordmark in the top left corner.
Instead of a top nav bar or a menu sidebar the main page renders links to main areas (blog, projects, live, about) as larger IC blocks on the PCB.
The blog contains musings, while projects contain technical documentation.
The live area can also provide a history of previous streams.

Navigating to other pages uses a visual effect of following traces connected to the respective IC into another area of the PCB.
A selected IC lights its outgoing trace. The camera pans at board scale along that route, with the departing board and the destination in view together as their traces meet. The route follows the exit on the current responsive layout.
The selected trace bridges a short gap between board areas. Unused traces end in vias beyond the viewport edge and clear the destination before the camera settles.
The router favors side and bottom exits when the detour is short, so the half-turn stays occasional.
Each reading area has an entrance beside its heading. When the trace exits above the home board, the reading area faces away from home and the camera makes a half-turn during the pan. Its heading enters first and settles upright, and new paragraphs or entries can extend the area without changing the journey.
Returning to the parent retraces the move in reverse. Breadcrumbs and tools stay anchored to the viewport. Reduced-motion navigation opens the destination immediately.
Each page has a shareable URL and supports normal browser navigation.

All pages that are off the main page get a back arrow overlaid in the top left corner.
It should return to the relevant parent page, such as the blog list from a blog post; returning to the main page is an acceptable fallback if necessary.

The board is laid out responsively at a fixed number of width breakpoints.
Changes between layouts are animated by morphing individual board elements.

List pages use a closer view of the PCB, with each entry represented by an IC containing its title and a short teaser.
Entry ICs are placed without overlap in a loose arrangement that adapts to the available width.
Virtualization can be used to keep large lists performant.

Pages containing long texts have a single column to contain the text.
Section and article text sits directly on the dotted PCB, without a panel fill or border.
That means for visual appeal there need to be electric components rendered in the margins.
The page scrolls normally, revealing more components as the visitor reads.

For image embedding, a component is available that frames the image to look like it is displayed on a prototyping display soldered directly onto the PCB.
Content can use Astro components through MDX.

The site supports German and English, including translations of content as well as interface text.
The browser language determines the initial language: German for German users and English otherwise.
An explicit language selection is stored in local storage.
When content is unavailable in the selected language, the original text is shown with a notice at the top.
