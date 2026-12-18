# Changelog

## Unreleased

- Removed encoded code a stolen login force-pushed into the build and script files.
- Shared links now show where the plug is: "Plug dey at Senate Building", with a picture of the same words, the note, and the minutes left.
- Fixed adding places on the local dev site, which Wrangler had started refusing.

- Music works on the live site. Songs are half the size and much softer, download in small pieces that retry on weak signal, and are kept on the phone after the first play.
- The map shows up faster on slow phones: about 2.3 s instead of 3.4 s in a low-end phone test.

- More generous limits, since many phones on mobile data share one address: 20 adds, 600 reads and 1,200 photo or music pieces a minute, and up to 25 places an hour per person.

- Google Maps is now the main map, with OpenStreetMap and then OSM France as fallbacks. A button under the locate button switches between the map and satellite view.
- Live at https://kaba.appmd.dev. The project, Worker, database and photo bucket are all named kaba. A build stops if VITE_SITE_URL isn't set, so share previews never point at localhost.

- Backup map: if OpenStreetMap's tiles keep failing, the map switches to OpenStreetMap France's tiles by itself.

- The map always opens zoomed in on the middle of Road 2, OAU main campus. It is light or dark to match your phone setting.
- Finding your location works on more phones and laptops: if a precise fix takes too long, it uses a rough one. You show as a pulsing blue dot.
- Shared links now look like /p/... and their previews show the place's own note, minutes left and photo.

- Directions open in Google Maps or Apple Maps only.
- Drag a sheet down by its handle to close it. A short drag springs back.
- Error messages are now short and fit on one line, shown in a small pill above the Add button. Everything is a size smaller on phones.

- First version, for convocation day. Open the site and you land on the map with every spot where rice was shared in the last hour.
- Add a place: pin your current location, add a short note or a photo if you like. It stays up for one hour, then disappears from the map and storage.
- Tap a pin to see its photo full size, its note and how long it has left, and open directions in your maps app.
- First visit shows a short welcome over a blurred map: your line in full and three quick steps about pinning where rice is shared.
- Two background songs play in a shuffled order after you join, streamed in small pieces. A button at the top turns them off.
- GitHub, music and "show where I am" buttons at the top right, in open-circle's textured button style. The Add button sits alone at the bottom with a metal-look ring.
- Share previews: links to the site show the "Drop a pin, start the convo, find your rice plug" image and a short description.
- Safety: limits on how many places one visitor can add, photo checks, location data stripped from photos, no tracking of raw IP addresses.
