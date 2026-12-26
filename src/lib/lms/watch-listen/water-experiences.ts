import type {
  InteractiveActivity,
  InteractiveExperience,
} from '@/lib/lms/interactive-experience-types';

/**
 * Job scenarios for "Introduction to Water Damage Restoration".
 * One per teaching lesson, so a learner can practise the idea they have just watched or heard.
 * Facts are recorded in data/courses/introduction-to-water-damage-restoration/evidence/.
 */

const DISCLAIMER =
  'Practice only. It does not assess your competency or replace your site procedure, a licensed trade or the equipment instructions.';

function experience(
  id: string,
  title: string,
  subtitle: string,
  activities: InteractiveActivity[]
): InteractiveExperience {
  return { id: `water-${id}`, title, subtitle, disclaimer: DISCLAIMER, activities };
}

export const WATER_EXPERIENCES: readonly InteractiveExperience[] = [
  experience('safety', 'The flooded hallway', 'Find the danger before it finds you.', [
    {
      id: 'hallway',
      type: 'scenario',
      title: 'On the job: at the front door',
      xp: 20,
      intro:
        'Water covers the hallway floor. The switchboard is on the hallway wall, and there is a tide mark above it.',
      steps: [
        {
          prompt: 'What do you do first?',
          choices: [
            {
              id: 'out',
              label: 'Stay out, keep everyone else out and get a licensed electrician',
              correct: true,
              feedback: 'Right. Nobody goes in until an electrician says it is safe.',
            },
            {
              id: 'switch',
              label: 'Walk in quickly and turn the power off at the board',
              feedback:
                'The board has been wet. Reaching for it while standing in water could kill you.',
            },
            {
              id: 'boots',
              label: 'Put on rubber boots, then go in',
              feedback: 'Rubber boots do not make a wet switchboard safe. Stay out.',
            },
          ],
        },
        {
          prompt:
            'The electrician has made it safe. The owner says a toilet backed up, but "only a little bit".',
          choices: [
            {
              id: 'light',
              label: 'Gloves and eye protection, because it is a small amount',
              feedback: 'The amount does not change what it is. It is sewage.',
            },
            {
              id: 'mask',
              label: 'Your normal work clothes and a P2',
              feedback: 'A P2 helps with what you breathe. It does nothing for your skin or eyes.',
            },
            {
              id: 'full',
              label: 'Coverall, rubber boots, sealed goggles, P2 and waterproof gloves',
              correct: true,
              feedback: 'Right. Sewage gets the full set, even when there is not much of it.',
            },
          ],
        },
        {
          prompt: 'You need to see how far it went under the house. The gap is low and tight.',
          choices: [
            {
              id: 'look',
              label: 'Crawl in for a quick look while the van is being unloaded',
              feedback:
                'Nobody would know if you got into trouble. A quick look is still going in.',
            },
            {
              id: 'plan',
              label: 'Wait until a competent person has assessed the space and set the controls',
              correct: true,
              feedback:
                'Right. If it is a confined space, you need a permit and a person outside who stays there.',
            },
            {
              id: 'phone',
              label: 'Go in, but keep your phone on',
              feedback: 'You may have no signal, or be unable to use it. It is not a rescue plan.',
            },
          ],
        },
      ],
    },
    {
      id: 'old-wall',
      type: 'decision',
      title: 'Decide: the old bathroom wall',
      xp: 20,
      scene:
        'The house was built in 1988. You need to open a wet bathroom wall, and nobody knows what the sheeting is.',
      prompt: 'What now?',
      choices: [
        {
          id: 'new',
          label: 'Cut it. A 1988 house is too new for asbestos.',
          feedback:
            'It is not. In Australia be suspicious before 1990, and still check up to the ban at the end of 2003. In New Zealand, before 2000.',
        },
        {
          id: 'small',
          label: 'Cut a small hole to look at it',
          feedback: 'A small hole can still release fibres. Test before you cut.',
        },
        {
          id: 'test',
          label: 'Leave it alone and get it tested first',
          correct: true,
          feedback: 'Right. If nobody knows, treat it as asbestos until a test says otherwise.',
        },
      ],
    },
  ]),
  experience('inspection', 'The stain on the ceiling', 'Follow the water to its real edge.', [
    {
      id: 'ceiling',
      type: 'scenario',
      title: 'On the job: below the upstairs shower',
      xp: 20,
      intro:
        'An upstairs shower has leaked for a few weeks. Downstairs, the owner shows you a stain half a metre across.',
      steps: [
        {
          prompt: 'How do you find out how far the water has gone?',
          choices: [
            {
              id: 'scan',
              label: 'Scan the ceiling and walls, then check with a moisture meter',
              correct: true,
              feedback: 'Right. Scan wide to find where to look, then prove it with the meter.',
            },
            {
              id: 'stain',
              label: 'Measure the stain, because that is where the water is',
              feedback:
                'The stain is only where it showed itself. Water runs along and down inside.',
            },
            {
              id: 'touch',
              label: 'Feel the wall with your hand',
              feedback: 'Paint can feel dry while the timber behind it is wet.',
            },
          ],
        },
        {
          prompt: 'The thermal camera shows a cool patch on the wall. What does it prove?',
          choices: [
            {
              id: 'wet',
              label: 'The wall is wet there',
              feedback: 'It might be. It might also be a draught or a cold pipe.',
            },
            {
              id: 'cool',
              label: 'Only that it is cooler, so check it with a meter',
              correct: true,
              feedback: 'Right. The camera sees temperature. The meter checks for moisture.',
            },
            {
              id: 'dry',
              label: 'Nothing, so ignore it',
              feedback: 'It is a good clue. Follow it up with the meter.',
            },
          ],
        },
        {
          prompt: 'When do you stop working outwards?',
          choices: [
            {
              id: 'match',
              label: 'When the readings match the same material in a dry part of the house',
              correct: true,
              feedback: 'Right. That is the real edge of the job.',
            },
            {
              id: 'room',
              label: 'At the corner of the room',
              feedback: 'Water does not stop at corners. Check the other side as well.',
            },
            {
              id: 'time',
              label: 'When you have taken ten readings',
              feedback: 'The number of readings does not matter. What they tell you does.',
            },
          ],
        },
      ],
    },
    {
      id: 'four-steps',
      type: 'sequence',
      title: 'Put the inspection in order',
      xp: 15,
      prompt: 'You are safe to go in. Put these steps in order.',
      items: [
        'Map how far the moisture has gone',
        'Check the water has stopped',
        'Record which materials are wet, and how badly',
        'Work out what kind of water it is and how long it has been there',
      ],
      correctOrder: [1, 3, 0, 2],
      successFeedback: 'Yes. Each step gives you what you need for the next one.',
      retryFeedback:
        'Not yet. Is water still getting in? Then, what kind is it? Only then, how far has it gone?',
    },
  ]),
  experience('source', 'The valve under the sink', 'Know the difference between held and fixed.', [
    {
      id: 'valve',
      type: 'scenario',
      title: 'On the job: the kitchen leak',
      xp: 20,
      intro:
        'A pipe under the kitchen sink has been leaking. The owner turned the valve, and the dripping stopped.',
      steps: [
        {
          prompt: 'Is the leak fixed?',
          choices: [
            {
              id: 'yes',
              label: 'Yes. It is not dripping.',
              feedback:
                'It is being held back. If someone opens the valve tonight, it starts again.',
            },
            {
              id: 'tape',
              label: 'It will be once you wrap some tape around the pipe',
              feedback: 'That is a patch, and it is not your trade. Get the plumber.',
            },
            {
              id: 'held',
              label: 'Not yet. It needs a licensed plumber, and a record of the repair.',
              correct: true,
              feedback: 'Right. The valve holds it. The plumber fixes it.',
            },
          ],
        },
        {
          prompt: 'The pipe is repaired. A wall on the far side of the room is wet too.',
          choices: [
            {
              id: 'same',
              label: 'It must be from the same pipe',
              feedback:
                'Maybe, but check. If the pipe does not explain it, there is a second source.',
            },
            {
              id: 'trace',
              label: 'Trace it, because one source may not explain all of it',
              correct: true,
              feedback: 'Right. Every wet area needs an explanation.',
            },
            {
              id: 'dry',
              label: 'Start drying both and see what happens',
              feedback:
                'If water is still getting in there, you will be drying it for a long time.',
            },
          ],
        },
        {
          prompt:
            'There is no pipe in that wall. It is the coldest wall in the house, and it is wettest on cold mornings.',
          choices: [
            {
              id: 'open',
              label: 'Cut the wall open to find the leak',
              feedback: 'There may be no leak to find. Test the simpler answer first.',
            },
            {
              id: 'condensation',
              label: 'Think about condensation, and check the surface temperature and the humidity',
              correct: true,
              feedback: 'Right. Damp air is meeting a cold surface, like a cold can on a hot day.',
            },
            {
              id: 'paint',
              label: 'Suggest waterproof paint',
              feedback: 'That hides the mark and leaves the cause.',
            },
          ],
        },
      ],
    },
    {
      id: 'roof',
      type: 'decision',
      title: 'Decide: the storm-damaged roof',
      xp: 20,
      scene:
        'Rain is coming in through broken tiles, and more is forecast tonight. There is a ladder on the van.',
      prompt: 'What do you do?',
      choices: [
        {
          id: 'climb',
          label: 'Get up there fast and pull a tarp over it before the rain',
          feedback: 'A wet, broken roof is how people fall. Being in a hurry makes it worse.',
        },
        {
          id: 'start',
          label: 'Start the drying equipment and deal with the roof tomorrow',
          feedback: 'You would be drying the rain as it comes in.',
        },
        {
          id: 'call',
          label: 'Call in a crew trained and equipped for roof work, and protect the rooms below',
          correct: true,
          feedback:
            'Right. The cover matters, and so does who puts it on. Keep people away from any sagging ceiling.',
        },
      ],
    },
  ]),
  experience('extraction', 'I have already cleaned it up', 'Get the water out while it is water.', [
    {
      id: 'kitchen',
      type: 'scenario',
      title: 'On the job: the burst hose',
      xp: 20,
      intro:
        'A hose burst under the sink. The owner has mopped, the floor looks dry, and they say it is all cleaned up.',
      steps: [
        {
          prompt: 'What do you say?',
          choices: [
            {
              id: 'check',
              label: 'Thank them, then check under the cabinets and floor edges with a meter',
              correct: true,
              feedback: 'Right. The mop only reached what it could touch.',
            },
            {
              id: 'leave',
              label: 'Great, then you do not need us',
              feedback: 'The floor is dry on top. You do not know about underneath yet.',
            },
            {
              id: 'fans',
              label: 'Put a fan in the kitchen to be safe',
              feedback: 'A fan will not lift water out from under a cabinet. Find it first.',
            },
          ],
        },
        {
          prompt: 'The carpet in the next room is soaked. What comes before you start extracting?',
          choices: [
            {
              id: 'photos',
              label: 'Check it is safe, check the source has stopped, and take photos',
              correct: true,
              feedback: 'Right. Once the water is gone, so is the proof that it was there.',
            },
            {
              id: 'airmovers',
              label: 'Turn on the air movers to get a head start',
              feedback: 'Extract first. Wring out the towel before you hang it up.',
            },
            {
              id: 'pull',
              label: 'Pull up all the carpet',
              feedback:
                'You may not need to. Check what kind of water it is and what is underneath.',
            },
          ],
        },
        {
          prompt: 'You have done several slow passes. How do you know you can stop?',
          choices: [
            {
              id: 'feel',
              label: 'The carpet feels all right through your boot',
              feedback: 'A boot cannot tell you what is in the underlay.',
            },
            {
              id: 'hour',
              label: 'You have been going for an hour',
              feedback: 'Time does not tell you how much water is left.',
            },
            {
              id: 'passes',
              label: 'Two passes in a row bring up very little, so you take readings',
              correct: true,
              feedback: 'Right. Those readings are where your drying record starts.',
            },
          ],
        },
      ],
    },
    {
      id: 'pump',
      type: 'decision',
      title: 'Decide: where to put the pump',
      xp: 20,
      scene:
        'The garage under a house is flooded. It is raining, and the only pump you have runs on petrol.',
      prompt: 'Where does it go?',
      choices: [
        {
          id: 'door',
          label: 'In the garage with the roller door open',
          feedback:
            'An open door is not enough. Carbon monoxide can still build up and get into the house.',
        },
        {
          id: 'outside',
          label: 'Outside, well away from doors and windows, with the hose run in',
          correct: true,
          feedback: 'Right. You cannot see or smell carbon monoxide, so the motor stays outside.',
        },
        {
          id: 'minutes',
          label: 'In the garage, but only for ten minutes',
          feedback: 'It can overcome you quickly, and you would get no warning smell.',
        },
      ],
    },
  ]),
  experience('setup', 'Setting up the lounge room', 'Move the damp air, then take the water out.', [
    {
      id: 'lounge',
      type: 'scenario',
      title: 'On the job: placing the equipment',
      xp: 20,
      intro:
        'Clean water has been extracted from a lounge room. You have air movers and a dehumidifier in the van.',
      steps: [
        {
          prompt:
            'The other technician says, "Just use the air movers. They do the drying." Do they?',
          choices: [
            {
              id: 'yes',
              label: 'Yes, moving air is all you need',
              feedback:
                'In a closed room the air fills up with moisture, and the drying slows down.',
            },
            {
              id: 'dehu',
              label: 'No, only the dehumidifier is needed',
              feedback: 'Without moving air, the wet surfaces give up their water slowly.',
            },
            {
              id: 'both',
              label:
                'Not on their own. They move the damp air, and the dehumidifier takes the water out of it.',
              correct: true,
              feedback: 'Right. Two jobs, two machines.',
            },
          ],
        },
        {
          prompt: 'Where do you point an air mover?',
          choices: [
            {
              id: 'along',
              label: 'At a low angle along the wall, where it meets the floor',
              correct: true,
              feedback: 'Right. The air runs along the wall and floor together.',
            },
            {
              id: 'middle',
              label: 'At the middle of the room',
              feedback: 'The walls and edges hold water too, and they would get very little air.',
            },
            {
              id: 'ceiling',
              label: 'Up at the ceiling',
              feedback: 'The wet surfaces are lower down. Send the air to them.',
            },
          ],
        },
        {
          prompt: 'The dehumidifier hose is sitting loose in the laundry sink.',
          choices: [
            {
              id: 'fine',
              label: 'That is fine, it is in the sink',
              feedback: 'It can kick out or get knocked. Then you have flooded the laundry.',
            },
            {
              id: 'fix',
              label: 'Fix the end so it cannot move, and watch it drain',
              correct: true,
              feedback: 'Right. Check it while you are still there.',
            },
            {
              id: 'bucket',
              label: 'Put it in a bucket instead',
              feedback: 'The bucket fills overnight, and nobody is there to empty it.',
            },
          ],
        },
      ],
    },
    {
      id: 'before-leaving',
      type: 'hazard-spot',
      title: 'Before you drive away',
      xp: 15,
      prompt: 'Choose everything that needs fixing before you leave.',
      options: [
        { id: 'lead', label: 'A power lead lying across the wet floor' },
        { id: 'tag', label: 'A machine with no current test tag' },
        { id: 'readings', label: 'No starting readings written down' },
        { id: 'window', label: 'The windows are closed' },
        { id: 'doorway', label: 'An air mover blocking the only way out' },
      ],
      correctIds: ['lead', 'tag', 'readings', 'doorway'],
      successFeedback: 'Yes. Closed windows are fine here, because the dehumidifier is running.',
      retryFeedback:
        'Not quite. Think about electricity, getting out in a hurry, and what you will compare tomorrow with.',
    },
  ]),
  experience('monitoring', 'Day seven', 'Let the readings make the decision.', [
    {
      id: 'corner',
      type: 'scenario',
      title: 'On the job: the last corner',
      xp: 20,
      intro:
        'It is day seven. Your drying goal is 12 per cent. Every spot is there except one corner, which reads 14.',
      steps: [
        {
          prompt: 'The owner is tired of the noise and asks you to take the machines away.',
          choices: [
            {
              id: 'explain',
              label: 'Show them the readings and keep that corner drying',
              correct: true,
              feedback: 'Right. You may be able to remove some machines, but not that corner’s.',
            },
            {
              id: 'close',
              label: 'Take them. It is close enough.',
              feedback:
                'That corner is not at the goal yet. Closed up, it can stay damp where nobody sees it.',
            },
            {
              id: 'average',
              label: 'Average the readings. The average is fine.',
              feedback: 'An average hides the wet spot. The room is dry when every spot is.',
            },
          ],
        },
        {
          prompt: 'The next day the corner still reads 14.',
          choices: [
            {
              id: 'wait',
              label: 'Wait another day or two',
              feedback: 'Flat means something is stopping it. Find out what.',
            },
            {
              id: 'other',
              label: 'Try a different meter until you get a 12',
              feedback: 'Changing meters changes the reading, not the wall.',
            },
            {
              id: 'why',
              label: 'Look for the reason: airflow, a hidden wet spot, or the source again',
              correct: true,
              feedback: 'Right. Then write down what you changed.',
            },
          ],
        },
        {
          prompt: 'The owner asks, "Will it be done by Friday?"',
          choices: [
            {
              id: 'promise',
              label: 'Yes, definitely',
              feedback: 'You cannot know that. If you are wrong, they stop trusting the rest.',
            },
            {
              id: 'readings',
              label: '"The readings will tell us. I will ring you after I take them tomorrow."',
              correct: true,
              feedback: 'Right. Promise what you can control.',
            },
            {
              id: 'noidea',
              label: '"No idea"',
              feedback: 'Honest, but not much help. Tell them what happens next.',
            },
          ],
        },
      ],
    },
    {
      id: 'goal',
      type: 'knowledge',
      title: 'Where does the goal come from?',
      xp: 10,
      prompt: 'What sets the drying goal for a wet timber wall frame?',
      options: [
        { id: 'last', label: 'The number you used on your last job' },
        { id: 'same', label: 'The same material in a dry part of this building' },
        { id: 'zero', label: 'Zero' },
      ],
      correctId: 'same',
      successFeedback: 'Yes. That is what normal looks like in this building.',
      incorrectFeedback:
        'Buildings differ, and timber always holds a little moisture. Measure the same material where it stayed dry.',
    },
  ]),
  experience('materials', 'The laundry floor', 'Keep it, dry it or take it out, and say why.', [
    {
      id: 'laundry',
      type: 'scenario',
      title: 'On the job: the washing machine hose',
      xp: 20,
      intro:
        'A washing machine drain hose came off two days ago. It is summer, and nobody was home until today.',
      steps: [
        {
          prompt: 'What kind of water are you dealing with?',
          choices: [
            {
              id: 'clean',
              label: 'Category one, because it came from the tap to begin with',
              feedback: 'It went through a load of washing, then sat for two warm days.',
            },
            {
              id: 'careful',
              label: 'At least category two, and possibly worse after two days',
              correct: true,
              feedback: 'Right. Where it came from and how long it sat both count.',
            },
            {
              id: 'none',
              label: 'It has nearly dried, so it does not matter',
              feedback: 'What was in the water is still there after the water has gone.',
            },
          ],
        },
        {
          prompt: 'The particleboard floor is swollen at the joins.',
          choices: [
            {
              id: 'keep',
              label: 'Dry it and it will shrink back',
              feedback: 'Swollen particleboard often does not go back, and it can lose strength.',
            },
            {
              id: 'cover',
              label: 'Lay the new vinyl over it',
              feedback: 'That seals in the damage, and possibly the moisture.',
            },
            {
              id: 'record',
              label:
                'Photograph and measure the swelling, check for asbestos, and put its removal in your scope',
              correct: true,
              feedback: 'Right. You have a reason, and you can show it.',
            },
          ],
        },
        {
          prompt: 'The assessor asks why the solid timber floor in the next room is staying.',
          choices: [
            {
              id: 'evidence',
              label: '"It is sound, here are the readings and photos, and we are drying it slowly"',
              correct: true,
              feedback: 'Right. The material, the condition and the plan are all there.',
            },
            {
              id: 'think',
              label: '"It looked all right to me"',
              feedback: 'Nobody can check a feeling. Give them the evidence.',
            },
            {
              id: 'always',
              label: '"We always keep timber"',
              feedback: 'Not always. It depends on the water, the time and the condition.',
            },
          ],
        },
      ],
    },
    {
      id: 'comes-out',
      type: 'hazard-spot',
      title: 'What comes out?',
      xp: 15,
      prompt: 'Sewage has soaked a room. Choose what you would expect to come out.',
      options: [
        { id: 'insulation', label: 'Wet wall insulation' },
        { id: 'underlay', label: 'Foam carpet underlay' },
        { id: 'plaster', label: 'Plasterboard the sewage soaked into' },
        { id: 'tap', label: 'A stainless steel sink' },
      ],
      correctIds: ['insulation', 'underlay', 'plaster'],
      successFeedback:
        'Yes. Soft things soak it up. A hard steel sink can be cleaned and disinfected. In an older building, check for asbestos before anything comes out.',
      retryFeedback: 'Not quite. Ask what has soaked it up, and what it only touched.',
    },
  ]),
  experience('sizing', 'The kitchen that will not dry', 'Measure, choose, then check.', [
    {
      id: 'kitchen-dining',
      type: 'scenario',
      title: 'On the job: planning the equipment',
      xp: 20,
      intro:
        'A kitchen and dining area is 9 metres long, 5 metres wide and 2.4 metres high. The floor and lower walls are wet.',
      steps: [
        {
          prompt: 'How much air is in the room?',
          choices: [
            {
              id: 'volume',
              label: '108 cubic metres',
              correct: true,
              feedback: 'Right. 9 times 5 is 45, and 45 times 2.4 is 108.',
            },
            {
              id: 'area',
              label: '45 cubic metres',
              feedback: '45 is the floor area, in square metres. Now times it by the height.',
            },
            {
              id: 'sum',
              label: '16.4 cubic metres',
              feedback: 'That adds the sides together. Multiply them instead.',
            },
          ],
        },
        {
          prompt: 'Why do the wet walls change your plan?',
          choices: [
            {
              id: 'nothing',
              label: 'They do not. Only the floor counts.',
              feedback: 'Then the walls would stay wet after the floor is dry.',
            },
            {
              id: 'bigger',
              label: 'The room has more air in it',
              feedback: 'The room is the same size. It has more wet surface.',
            },
            {
              id: 'surface',
              label: 'There is more wet surface, so it needs more moving air',
              correct: true,
              feedback: 'Right. Air movers work on surfaces, and walls count.',
            },
          ],
        },
        {
          prompt: 'Day three, and the readings have stopped falling.',
          choices: [
            {
              id: 'add',
              label: 'Bring another dehumidifier',
              feedback: 'Perhaps later. First find out what is stopping it.',
            },
            {
              id: 'look',
              label: 'Check for open windows, hidden wet spots and a source that is still leaking',
              correct: true,
              feedback: 'Right. More machines will not fix an open window.',
            },
            {
              id: 'remove',
              label: 'Take the machines away, because it has finished',
              feedback: 'Stopped is not the same as dry. Compare it with your drying goal.',
            },
          ],
        },
      ],
    },
    {
      id: 'days',
      type: 'knowledge',
      title: 'How many days?',
      xp: 10,
      prompt: 'The owner wants to know exactly how many days it will take. What do you tell them?',
      options: [
        { id: 'three', label: 'Three days. It is always about three.' },
        {
          id: 'measure',
          label: 'What you will measure, when, and that you will ring with the result',
        },
        { id: 'ask', label: 'To ask their insurer' },
      ],
      correctId: 'measure',
      successFeedback: 'Yes. That is a promise you can keep.',
      incorrectFeedback:
        'No two buildings dry the same way. Tell them what you will measure and when they will hear from you.',
    },
  ]),
];
