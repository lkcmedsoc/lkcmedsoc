# Plasmic components, explained simply

## What is a component?

A component is a ready-made Lego brick that someone already built in code.
You drag it onto a page. It does a job you cannot do with plain boxes and text.

Plain boxes and text (frames) are for **how it looks**.
Components are for **what it does**: fetch live info, format text, react to a click, move, open a menu.

**Rule of thumb:** if it is only a look (a coloured box, a heading, a button that links somewhere), use plain frames. You only need a component when the thing needs live information or behaviour.

## The three kinds we have

### 1. Data boxes ("hubs"): bring in live information

An empty box that goes and gets information from our database, then lets everything you put inside it use that information. It draws nothing on its own. You design inside it.

Think: a **water pipe**. The pipe brings the water. You decide what the tap looks like.

| Name in Studio | Brings in | Use it on |
|---|---|---|
| Student groups hub | all the student groups | the Student Groups page, Home |
| Group page hub | one group | each group's own page |
| Events hub | events, with search and filters | Events page, Home |
| Event page hub | one event | each event's own page |
| News hub | news stories | Gazette pages, Home |
| Post page hub | one article | each article page |
| People hub | people, with search | Leadership, About, Home |
| Honour roll hub | the honour roll terms | Honour Roll pages |
| Committee page hub | one committee | each committee page |
| House page hub | one house | each house page |
| House system hub | all the houses | the House System page |

**Inside a hub, build with plain frames.** Draw a text box, a picture, a card, then bind it to the hub's data ("Use dynamic value", for example the group's name). Repeat a card once per item the same way. No special component is needed for names, pictures, tags, counts, search boxes or filter chips. The Student groups page is built this way.

**Need one when:** a page must show real, changing information. Put the hub at the top, then build inside it.

### 2. Ready-made widgets: a job a plain box cannot do

Drop it in. It does its thing, you mostly just style around it. Each one exists because it needs real code: formatting, animation, calendar files, sign-in, a live feed.

| Name in Studio | What it does | Why not a plain box |
|---|---|---|
| Widget: group page write-up, Widget: committee or house write-up, Widget: honour roll term write-up, Widget: article body | shows a page's long, formatted text | the text is markdown; a plain text box would show the raw symbols |
| Widget: group social icon | the right icon for each link (Instagram, website...) | picks the icon from the link; a plain box would show the web address |
| Widget: event calendar, RSVP and ticket | add-to-calendar, RSVP and ticket buttons | real behaviour, including the calendar file |
| Hero spotlight (latest news photo) | the Home hero: a big photo of the latest news that changes by itself | rotates on a timer |
| House panels (hover to open) | the row of house photos that open on hover | animation |
| Rolling number (odometer) | a number that rolls up like a car odometer | animation |
| Upcoming events (cards), Events listing | the next events as cards, or a full list | ready-made lists |
| Flagship events | the big events that have their own page | ready-made list |
| Sign-in form | the sign-in box | real sign-in logic |
| Photo, Person photo (round) | a picture that never shows a broken box, or a round photo with initials | fallbacks |
| Fade in on scroll, Hover lift | wrap anything to make it fade in, or rise when hovered | effects |

**Need one when:** you want exactly that widget on a page.

### 3. Header bits

The three pieces of the site header: **Menu (desktop)**, **Menu button (phones)**, **Search button**, plus **Site header (editable content)** which holds them. You will rarely touch these.

## How to tell which one you need

1. Does it show real information from our database? Start with a **data box**, then build inside it with plain frames bound to its data.
2. Does it need formatting, animation, calendar files or sign-in? Use the matching **widget**.
3. Is it only a look? Use plain **frames**. No component needed.
