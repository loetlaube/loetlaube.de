# loetlaube.de

This repository contains the implementation of the website hosted at [loetlaube.de](https://loetlaube.de).

Lötlaube (German for _soldering shed_) is the project name for my personal streaming endeavors.
In mid 2026 I started getting into the electronics and soldering hobby.
I accumulated more and more equipment for my workbench, including a microscope.
When I noticed that for PCB reverse engineering I wanted a camera to capture still images _through the microscope_ I got myself one.
At that point, getting to the idea to stream the camera's output online was merely a matter of time.
Especially when considering that I have been closely following the Canadian youtuber [nanofix](https://www.youtube.com/@nanofixca) since early on in my soldering career.

The goal of the website is to have a more polished presence on the web than e.g. Youtube or Twitch would allow me to have while also serving as a hub to forward people to my channels on the different platforms.
On top, having a dedicated website is a nice way to publish non-video content like a blog, project archive with documentation and search, interactive tools etc.

Loetlaube.de is hosted via Github pages.
The blog aspect of the website calls for a way to dump markdown files into the repo on the go.
This means the deployment has to involve a build step - aka a static site generator.
To keep the tech stack homogenous, the project commits to using Javascript/Typescript as programming language of choice.
Astro still seems to be the strongest contender in that space.
