/* ------------------------------------------------------------------
   This is the only file you need to edit.

   To put a project on a floor, fill in one of the empty { } slots:

   { title: 'Project name',
     about: 'One or two sentences about it.',
     tools: ['React', 'Java'],
     image: 'projects/my-project.jpg',        a picture you put in the "projects" folder
     live:  'https://my-project.vercel.app',  leave out if there is none
     code:  'https://github.com/...' }        leave out if there is none

   Leave a slot as { } and it stays a tidy empty frame. Add more { } for more slots.
   ------------------------------------------------------------------ */
window.CONTENT = {
  name: 'Suryansh Sah',
  role: 'Full-stack developer and video editor',
  intro: 'I build for the web, from the page you see to the server behind it. I also edit video and take photos.',

  contact: {
    email: 'suryanshshankar20@gmail.com',
    github: 'https://github.com/Suryanshsah',
    linkedin: 'https://www.linkedin.com/in/suryansh-sah-b682ab326/',
    instagram: 'https://www.instagram.com/suryansh_sah/'
  },

  /* floor 1 */
  frontend: {
    about: 'Everything a visitor sees, taps and scrolls.',
    skills: ['HTML', 'CSS', 'JavaScript', 'Bootstrap', 'jQuery'],
    projects: [{}, {}, {}, {}, {}, {}]
  },
  /* floor 2 */
  backend: {
    about: 'Servers, data and the rules in between.',
    skills: ['Node.js', 'Java', 'Python', 'Firebase'],
    projects: [{}, {}, {}]
  },
  /* floor 3 */
  fullstack: {
    about: 'Java and web development, joined up from the browser to the database.',
    skills: ['Java', 'JavaScript', 'Node.js', 'Firebase'],
    projects: [{}, {}, {}]
  },
  /* floor 4 */
  opencv: {
    about: 'Programs that look at a picture and understand it.',
    skills: ['Python', 'OpenCV'],
    projects: [{}, {}, {}]
  },

  /* floor 5. file: a video you put in the "videos" folder (MP4). link: a YouTube or Instagram address.
     Example: { title: 'My showreel', file: 'videos/showreel.mp4' } */
  video: {
    about: 'Cutting, colour and motion.',
    skills: ['Premiere Pro', 'After Effects', 'Photoshop', 'Lightroom'],
    reels: [{}, {}, {}]
  },

  /* floor 6. Put pictures in the "photos" folder.
     Example: { src: 'photos/lake.jpg', caption: 'Morning at the lake' } */
  photo: {
    about: 'My best photos, one frame at a time.',
    skills: ['Photography', 'Lightroom', 'Photoshop'],
    photos: [{}, {}, {}, {}, {}, {}, {}, {}, {}]
  },

  /* the button at the top of the lift */
  dream: 'This floor is still being built.'
};
