import type {
  InteractiveActivity,
  InteractiveExperience,
} from '@/lib/lms/interactive-experience-types';

/**
 * Job scenarios for "Introduction to Using Personal Protective Equipment".
 * One per teaching lesson, so a learner can practise the idea they have just watched or heard.
 * Facts are recorded in data/courses/introduction-to-using-personal-protective-equipment/evidence/.
 */

const DISCLAIMER =
  'Practice only. It does not assess your competency or replace your site procedure, a fit test or the safety data sheet.';

function experience(
  id: string,
  title: string,
  subtitle: string,
  activities: InteractiveActivity[]
): InteractiveExperience {
  return { id: `ppe-${id}`, title, subtitle, disclaimer: DISCLAIMER, activities };
}

export const PPE_RESPIRATORY = experience(
  'respiratory',
  'The mouldy laundry wall',
  'Choose a respirator, check it, and know when to leave.',
  [
    {
      id: 'laundry-wall',
      type: 'scenario',
      title: 'On the job: opening a mouldy wall',
      xp: 20,
      intro:
        'You are about to cut out mouldy plasterboard in a small laundry. The homeowner kindly offers you a blue surgical mask from the chemist.',
      steps: [
        {
          prompt: 'What do you wear?',
          choices: [
            {
              id: 'surgical',
              label: 'The surgical mask. Something is better than nothing.',
              feedback:
                'A surgical mask does not seal, so air goes around the edges and takes the spores with it. Try again.',
            },
            {
              id: 'p2',
              label: 'A P2 respirator you have been fit tested for',
              correct: true,
              feedback:
                'Right. It filters fine particles and it seals to your face. Thank the homeowner and ask them to stay out of the area.',
            },
            {
              id: 'two',
              label: 'Two surgical masks, one over the other',
              feedback: 'Two masks that do not seal still do not seal. Try again.',
            },
          ],
        },
        {
          prompt:
            'You cover the filters and breathe in. The mask pulls in, then slowly slides back. What now?',
          choices: [
            {
              id: 'start',
              label: 'It pulled in, so start work',
              feedback: 'It has to pull in and stay in. Sliding back means air is leaking in.',
            },
            {
              id: 'tight',
              label: 'Pull the straps as tight as they go and start',
              feedback:
                'Overtightening can bend the mask out of shape and make a new leak. You also have not checked it again.',
            },
            {
              id: 'refit',
              label: 'Refit the straps and check again. No seal, no entry.',
              correct: true,
              feedback: 'Right. Adjust, check again, and only go in once it holds.',
            },
          ],
        },
        {
          prompt: 'Forty minutes in, breathing is harder. There is one small section left.',
          choices: [
            {
              id: 'leave',
              label: 'Leave the area, then change the filter or mask',
              correct: true,
              feedback:
                'Right. Harder breathing means the filter is loading up. Leave first and change it in clean air.',
            },
            {
              id: 'finish',
              label: 'Finish the last section, then change it',
              feedback:
                'As the filter clogs, more air can be dragged in through the edges. The last section can wait.',
            },
            {
              id: 'lift',
              label: 'Lift the mask for a few good breaths, then carry on',
              feedback: 'Those good breaths are full of what you came to remove. Leave first.',
            },
          ],
        },
      ],
    },
    {
      id: 'fit-words',
      type: 'knowledge',
      title: 'Fit test or fit check?',
      xp: 10,
      prompt: 'You passed a fit test on this mask three months ago. What do you still do today?',
      options: [
        { id: 'nothing', label: 'Nothing. The fit test covers the year.' },
        { id: 'check', label: 'A fit check every time you put it on' },
        { id: 'retest', label: 'Another fit test before each job' },
      ],
      correctId: 'check',
      successFeedback:
        'Yes. The fit test shows the mask can seal on your face. The fit check shows it is sealed right now.',
      incorrectFeedback:
        'The fit test shows a mask can seal on your face. It cannot tell you if today it is sitting properly.',
    },
    {
      id: 'old-board',
      type: 'decision',
      title: 'Decide: something unexpected in the wall',
      xp: 20,
      scene:
        'Behind the plasterboard in this 1970s house you find old cement sheeting that might contain asbestos. You are already wearing a P2.',
      prompt: 'What do you do?',
      choices: [
        {
          id: 'careful',
          label: 'Keep going carefully, because you have a P2 on',
          feedback:
            'A mask does not make it safe to disturb. It protects only you, and only if everything else is right.',
        },
        {
          id: 'sweep',
          label: 'Sweep up the broken bits, then ring the office',
          feedback: 'Sweeping puts fibres in the air. Leave everything where it is.',
        },
        {
          id: 'stop',
          label: 'Stop, leave it alone, keep people out and get it assessed',
          correct: true,
          feedback: 'Right. Treat it as asbestos until a competent person says otherwise.',
        },
      ],
    },
  ]
);

export const PPE_EYES = experience(
  'eyes',
  'Spraying above your head',
  'Pick eye protection for the worst second of the job.',
  [
    {
      id: 'subfloor-spray',
      type: 'scenario',
      title: 'On the job: under the house',
      xp: 20,
      intro:
        'You are treating floor joists in a low subfloor. The spray goes up, and the drips come down.',
      steps: [
        {
          prompt: 'What goes over your eyes?',
          choices: [
            {
              id: 'glasses',
              label: 'Safety glasses with side shields',
              feedback: 'They are open at the edges. Drips from above can run straight in.',
            },
            {
              id: 'goggles',
              label: 'Sealed goggles with indirect vents',
              correct: true,
              feedback:
                'Right. They seal all the way round, and the covered vents keep liquid out.',
            },
            {
              id: 'shield',
              label: 'A face shield on its own',
              feedback:
                'It is open underneath, so liquid can bounce up behind it. Use it over goggles, not instead of them.',
            },
          ],
        },
        {
          prompt: 'Halfway through, the goggles fog up and you cannot see.',
          choices: [
            {
              id: 'forehead',
              label: 'Push them up on your forehead for a minute',
              feedback: 'That is the minute the drip arrives.',
            },
            {
              id: 'glove',
              label: 'Reach in and wipe the inside with your glove',
              feedback: 'Your glove has product on it. You would be putting it next to your eye.',
            },
            {
              id: 'out',
              label: 'Stop spraying, come out, then clear them',
              correct: true,
              feedback: 'Right. Leave the hazard first, then take the goggles off.',
            },
          ],
        },
      ],
    },
    {
      id: 'splash-order',
      type: 'sequence',
      title: 'Put it in order: a splash in the eye',
      xp: 20,
      prompt: 'Your workmate gets product in one eye. Put these steps in order.',
      items: [
        'Get medical help, and take the label or safety data sheet',
        'Start rinsing with cool running water straight away',
        'Keep rinsing for at least 15 minutes while someone rings the Poisons line',
        'Take contact lenses out as soon as you can',
      ],
      correctOrder: [1, 3, 2, 0],
      successFeedback:
        'Right. Water first, lenses out, keep going, then get it looked at. Poisons Information is 13 11 26 in Australia and 0800 764 766 in New Zealand.',
    },
    {
      id: 'why-goggles',
      type: 'knowledge',
      title: 'Check the idea',
      xp: 10,
      prompt: 'Why does a face shield go over goggles instead of replacing them?',
      options: [
        { id: 'open', label: 'The shield is open underneath, so splash can get behind it' },
        { id: 'heavy', label: 'The shield is too heavy to wear alone' },
        { id: 'scratch', label: 'The shield stops the goggles getting scratched' },
      ],
      correctId: 'open',
      successFeedback: 'Yes. The shield covers your skin. The goggles seal your eyes.',
      incorrectFeedback: 'Think of an umbrella. What happens when water bounces up from below?',
    },
  ]
);

export const PPE_HEAD = experience(
  'head',
  'The sagging ceiling',
  'Make the area safe first. Then wear the helmet properly.',
  [
    {
      id: 'ceiling',
      type: 'decision',
      title: 'Decide: "It has been like that for years"',
      xp: 20,
      scene:
        'A hallway ceiling is stained and sagging. The owner walks under it and tells you it has been like that for years. Your helmet is in your hand.',
      prompt: 'What is your first move?',
      choices: [
        {
          id: 'helmet',
          label: 'Put the helmet on and go under to take a photo',
          feedback:
            'A helmet softens a small hit. It will not hold up a soaked ceiling. Take the photo from the doorway.',
        },
        {
          id: 'clear',
          label: 'Keep everyone out from underneath until it is made safe',
          correct: true,
          feedback:
            'Right. Remove people from the danger first. The helmet covers what is left over.',
        },
        {
          id: 'poke',
          label: 'Press it gently to see how soft it is',
          feedback: 'That could be the push that brings it down, with you underneath.',
        },
      ],
    },
    {
      id: 'helmet-check',
      type: 'hazard-spot',
      title: 'Spot it: which helmets come out of the van?',
      xp: 20,
      prompt: 'Select every helmet that should not be used today.',
      options: [
        { id: 'knock', label: 'Took a hard knock last week, but looks perfect' },
        { id: 'dirty', label: 'Dusty, but sound and in date' },
        { id: 'fray', label: 'Webbing inside is starting to fray' },
        { id: 'date', label: 'Past the replacement date the maker gives' },
        { id: 'loose', label: 'The dial needs a turn to make it snug' },
      ],
      correctIds: ['knock', 'fray', 'date'],
      successFeedback:
        'Right. Hard knock, worn harness or past its date: take it out of use. Dust wipes off, and a dial just needs turning.',
    },
    {
      id: 'why-gap',
      type: 'knowledge',
      title: 'Check the idea',
      xp: 10,
      prompt: 'Why is there a gap between the helmet shell and your head?',
      options: [
        { id: 'storage', label: 'To hold gloves or a phone' },
        { id: 'air', label: 'Only to keep your head cool' },
        { id: 'stretch', label: 'So the harness can stretch and soak up the hit' },
      ],
      correctId: 'stretch',
      successFeedback: 'Yes. Like a hand moving back as it catches a ball. Keep the gap empty.',
      incorrectFeedback: 'Think about catching a ball. What happens if your hand cannot move back?',
    },
  ]
);

export const PPE_HEARING = experience(
  'hearing',
  'Two minutes, six times',
  'See how short gaps in protection add up.',
  [
    {
      id: 'plug-steps',
      type: 'sequence',
      title: 'Put it in order: fitting a foam plug',
      xp: 20,
      prompt: 'Put the steps in order.',
      items: [
        'Hold it in place while it swells',
        'Roll the plug into a thin, smooth tube with clean hands',
        'Slide the plug in',
        'Reach over your head and pull the top of your ear up and back',
        'Cup your hands over your ears to check for leaks',
      ],
      correctOrder: [1, 3, 2, 0, 4],
      successFeedback:
        'Right. Roll, reach, slide, hold, check. If cupping your hands makes it much quieter, refit the plugs.',
    },
    {
      id: 'halving',
      type: 'knowledge',
      title: 'Work it out: how long is too long?',
      xp: 10,
      prompt:
        'At 85 decibels the limit is 8 hours. Every extra 3 decibels halves the time. How long at 91 decibels without protection?',
      options: [
        { id: 'six', label: '6 hours' },
        { id: 'four', label: '4 hours' },
        { id: 'two', label: '2 hours' },
      ],
      correctId: 'two',
      successFeedback: 'Yes. 85 is 8 hours, 88 is 4 hours, 91 is 2 hours.',
      incorrectFeedback: 'Go up in steps of 3: 85, then 88, then 91. Halve the time at each step.',
    },
    {
      id: 'two-minutes',
      type: 'decision',
      title: 'Decide: "I am only in here for two minutes"',
      xp: 20,
      scene:
        'Your workmate keeps ducking into the plant room without hearing protection to check a gauge. It is their sixth trip today.',
      prompt: 'What works best?',
      choices: [
        {
          id: 'muffs',
          label: 'Hang earmuffs at the door, and ask if the gauge can be read from outside',
          correct: true,
          feedback:
            'Right. Fewer trips into the noise comes first, and muffs go on in a second for the trips that are left.',
        },
        {
          id: 'leave',
          label: 'Leave it. Two minutes is nothing.',
          feedback:
            'Six trips is twelve minutes at full strength, and it adds to the rest of the day.',
        },
        {
          id: 'fast',
          label: 'Tell them to be quicker',
          feedback: 'It helps a little, but the noise still reaches their ears every time.',
        },
      ],
    },
  ]
);

export const PPE_BODY = experience(
  'body',
  'The quick look under the house',
  'Keep contamination off you, and stop it travelling.',
  [
    {
      id: 'assessor',
      type: 'scenario',
      title: 'On the job: the assessor is in a hurry',
      xp: 20,
      intro:
        'There is sewage and mould in the subfloor. The assessor arrives in office clothes and wants a quick look.',
      steps: [
        {
          prompt: 'What do you say?',
          choices: [
            {
              id: 'quick',
              label: '"Go on, just do not touch anything."',
              feedback:
                'Shoes, sleeves and lungs all touch things. Contamination does not check the time.',
            },
            {
              id: 'suit',
              label:
                '"Happy to. Suit, boots, gloves and a respirator that fits you, or I can show you photos."',
              correct: true,
              feedback: 'Right. You are helpful and nobody carries the job back to their car.',
            },
            {
              id: 'no',
              label: '"No one goes in." Then walk off.',
              feedback:
                'Safe, but the assessor still needs the information. Offer a way to get it.',
            },
          ],
        },
        {
          prompt: 'You are about to pour concentrated cleaner. Which gloves?',
          choices: [
            {
              id: 'thin',
              label: 'The thin nitrile pair you already have on',
              feedback:
                'Some chemicals pass through a thin glove with no hole to see. Check before you pour.',
            },
            {
              id: 'double',
              label: 'Two thin pairs, to be safe',
              feedback: 'Doubling the wrong material does not make it the right one.',
            },
            {
              id: 'sds',
              label: 'The type named in section 8 of the safety data sheet',
              correct: true,
              feedback: 'Right. Section 8 tells you which glove material suits that product.',
            },
          ],
        },
      ],
    },
    {
      id: 'overlap',
      type: 'knowledge',
      title: 'Check the idea: roof tiles',
      xp: 10,
      prompt: 'You are suited up for a sewage job. Where does the glove go?',
      options: [
        { id: 'under', label: 'Tucked under the sleeve cuff' },
        { id: 'over', label: 'Over the sleeve cuff, taped if there will be splashing' },
        { id: 'short', label: 'Stopping just before the cuff' },
      ],
      correctId: 'over',
      successFeedback:
        'Yes. The glove overlaps the cuff, and tape closes the join. Asbestos work is different: there the cuff goes over the glove.',
      incorrectFeedback: 'Think of roof tiles. You want the join covered, with no bare wrist.',
    },
    {
      id: 'suit-off',
      type: 'hazard-spot',
      title: 'Spot it: taking the suit off',
      xp: 20,
      prompt: 'Select every habit that spreads contamination.',
      options: [
        { id: 'shake', label: 'Shaking the suit out before bagging it' },
        { id: 'inside', label: 'Rolling the suit inside out' },
        { id: 'van', label: 'Walking to the van before taking it off' },
        { id: 'bag', label: 'Bagging it where you took it off' },
        { id: 'mask', label: 'Taking the mask off first so you can breathe easily' },
      ],
      correctIds: ['shake', 'van', 'mask'],
      successFeedback:
        'Right. Roll it inside out, bag it there, and keep the mask on until you are in clean air.',
    },
  ]
);

export const PPE_LAYERING = experience(
  'layering',
  'Mind the gaps',
  'Put it on, check the joins, and take it off in the right order.',
  [
    {
      id: 'order-on',
      type: 'sequence',
      title: 'Put it in order: gearing up',
      xp: 20,
      prompt: 'You are heading into a contaminated subfloor. Put the steps in order.',
      items: [
        'Goggles on, sitting flat above the respirator',
        'Gloves on, over the sleeve cuffs',
        'Boots on',
        'Respirator on bare skin, then the fit check',
        'Coverall on, with the legs over the boots',
        'Hood up, over the straps',
      ],
      correctOrder: [2, 4, 3, 0, 5, 1],
      successFeedback:
        'Right. Start at the ground, work up to your face, and finish with your hands.',
    },
    {
      id: 'van-mirror',
      type: 'decision',
      title: 'Decide: the van mirror',
      xp: 20,
      scene:
        'Everything is on. In the van mirror you see a strip of bare cheek, about 30 mm, between your hood and your respirator.',
      prompt: 'What do you do?',
      choices: [
        {
          id: 'fine',
          label: 'Go in. It is only a small gap.',
          feedback: 'Dirt only needs a small gap. This is the best time to fix it.',
        },
        {
          id: 'strap',
          label: 'Loosen the respirator and slide it over the hood',
          feedback: 'The respirator must seal on bare skin. Fabric under it makes a leak.',
        },
        {
          id: 'fix',
          label: 'Pull the hood forward, then turn your head and check it stays',
          correct: true,
          feedback:
            'Right. Close the gap and test it while you move. If the hood still will not reach, change the suit size.',
        },
      ],
    },
    {
      id: 'order-off',
      type: 'sequence',
      title: 'Put it in order: coming out',
      xp: 20,
      prompt: 'You are in the transition area. Put the steps in order.',
      items: [
        'Goggles off by the strap',
        'Wash your hands and face',
        'Roll the suit and outer gloves off, inside out',
        'Clean your hands or put on fresh gloves',
        'Move to clean air and take the respirator off by its straps',
      ],
      correctOrder: [2, 3, 0, 4, 1],
      successFeedback:
        'Right. Dirtiest first, mask last. Follow your site procedure if it sets a different order for the hazard.',
    },
  ]
);

export const PPE_INSPECTION = experience(
  'inspection',
  'Only twenty minutes',
  'Find the fault at the van, not halfway through the job.',
  [
    {
      id: 'van-check',
      type: 'hazard-spot',
      title: 'Spot it: the two-minute check',
      xp: 20,
      prompt: 'You lay out your gear at the van. Select everything that should not go in with you.',
      options: [
        { id: 'strap', label: 'A respirator strap that stays stretched' },
        { id: 'dust', label: 'Clean goggles with a little dust on the frame' },
        { id: 'valve', label: 'An outlet valve that is curled at the edge' },
        { id: 'glove', label: 'A glove with a pinhole between the fingers' },
        { id: 'filter', label: 'A sealed filter, in date, right type for the job' },
      ],
      correctIds: ['strap', 'valve', 'glove'],
      successFeedback:
        'Right. A tired strap, a curled valve and a pinhole all let the outside in. Take them out of the van.',
    },
    {
      id: 'twenty',
      type: 'decision',
      title: 'Decide: "It is only twenty minutes"',
      xp: 20,
      scene:
        'The respirator filter is discoloured and nobody knows when it was opened. There are no spares in this van. Your workmate says it is only twenty minutes.',
      prompt: 'What do you do?',
      choices: [
        {
          id: 'wait',
          label: 'Stay out until a new filter arrives, and do other work meanwhile',
          correct: true,
          feedback: 'Right. A filter you cannot trust is the same as no filter.',
        },
        {
          id: 'short',
          label: 'Go in and keep it under twenty minutes',
          feedback: 'The filter does not know how long you are staying.',
        },
        {
          id: 'swap',
          label: 'Tap the dust out of the filter and refit it',
          feedback:
            'Tapping can damage the filter and puts the dust back in the air near your face.',
        },
      ],
    },
    {
      id: 'storage',
      type: 'knowledge',
      title: 'Check the idea: storage',
      xp: 10,
      prompt: 'Where should your clean, dry respirator live between jobs?',
      options: [
        { id: 'hook', label: 'On a hook in the van, so it airs out' },
        { id: 'dash', label: 'On the dashboard, where you can find it' },
        { id: 'case', label: 'In a sealed bag or hard case, away from sun and chemicals' },
      ],
      correctId: 'case',
      successFeedback: 'Yes. Clean, dry, sealed, shaded.',
      incorrectFeedback:
        'Sun hardens the rubber, and filters left in the open keep picking up what is in the air.',
    },
  ]
);

export const PPE_EXPERIENCES: InteractiveExperience[] = [
  PPE_RESPIRATORY,
  PPE_EYES,
  PPE_HEAD,
  PPE_HEARING,
  PPE_BODY,
  PPE_LAYERING,
  PPE_INSPECTION,
];
