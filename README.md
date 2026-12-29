# Same Pill?

**The refill looks different. Put one old pill next to the new ones, take a photo, and see whether it really is.**

Pharmacies switch makers, and the same medicine arrives in another colour or shape. People notice, worry and sometimes stop: in a [study of patients after a heart attack](https://pubmed.ncbi.nlm.nih.gov/25023248/), a change of pill colour went with 34 percent higher odds of stopping the medicine, and a change of shape with 66 percent. The opposite also happens: a wrong pill in the box that looks almost right. By eye, "is this one a bit bigger?" is hard. In one photo it can be measured.

![The new pills are 14 percent bigger across](docs/screenshot.jpg)

## Run it

A plain web page: no server program, no account, no database of pills. The photo never leaves the device. Browsers only load the files over http, so start any small web server:

    python -m http.server 8000 --directory site

Open http://localhost:8000. Put one old pill on the left, up to eight new ones next to it, on plain paper.

## How it works

Other pill apps try to *name* the pill from a big database, and need one for every country. This asks an easier question that needs none: are these two the same? ([site/core.js](site/core.js), no trained model)

1. **Find the pills.** The paper is learned from the edge of the photo; what stands out and is solid in shape is a pill. A missed one can be added by pressing it.
2. **Take out the lamp.** Light from one side makes a pill look darker on the other side of the paper. The paper itself shows how much, so this is removed.
3. **Compare five things**: brightness, colour, size, length against width, and whether it has two colours. Old and new are in the same photo, so no ruler and no colour card are needed. The middle value of the new pills counts; if they differ from each other, it says that instead.
4. **Line up the marks.** The letters stamped into the pill are not read. Every pill is enlarged and turned until its marks match the old one, so that you can compare them.

## How accurate

**Small differences on plain paper.** Pictures of real pills were laid on six kinds of paper with shadow, a lamp on one side, tilt, blur and noise. The new pills were changed by a known amount. 15 kinds of pill, none used while building, 640 photos, 635 answered:

| change of the new pills | called different | hard to tell |
|---|---|---|
| none (157 photos) | 1% | 2% |
| 5% bigger or smaller across | 33% | 28% |
| 8% | 85% | 15% |
| 12% | 98% | 2% |
| 20% | 100% | 0% |
| 10% longer in shape | 10% | 51% |
| 15% | 80% | 10% |
| 25% | 93% | 5% |
| slightly other colour (4 units) | 35% | 65% |
| other colour (6 units) | 97% | 3% |
| 10 units darker or lighter | 98% | 2% |

A colour difference of about 2 units is just visible when two patches touch.

**Real photos.** 822 groups from photos in which several pills lie together in a plastic box: all 645 groups of different pills were called different, and 5% of the 177 groups of equal pills were wrongly called different. This is weaker proof than it sounds. The different ones mostly had clearly different colours, the equal ones were only two kinds, and I set the wider limits for photos without plain paper while looking at these photos. Wrong outlines, which the user can see, were left out.

Two things went wrong on the way. The correction for the lamp, good on paper, made 81% of equal pills look different in the plastic box, because a box is not paper. Now the page checks whether the background is plain, and if not, it leaves the correction out and says that small differences cannot be seen. And a fitted rule that scored well almost ignored shape, because colour alone solved the photos it learned from; it would have missed a round and an oval pill of the same colour. I replaced it with one limit per property.

Full output: [reports/final.txt](reports/final.txt).

## What is not tested yet

Two real boxes of the same medicine from two makers, photographed with a phone. The small-difference table comes from pictures built by a script.

## Limits

- **"Looks the same" does not mean it is the same medicine.** Many pills are small, round and white. Name and strength on the box decide.
- A different look is a reason to ask a pharmacist, not a reason to stop taking it.
- It does not read the stamped letters, and it is not a medical device.

## Repeat the numbers

    pip install -r requirements.txt
    python -m pytest
    python eval/paper.py path/to/MEDISEG/32pills test 901 320
    python eval/photos.py path/to/MEDISEG/32pills photos.json
    python eval/real.py photos.json

The tests need Node 18 or newer.

## Credits

Pill photos: [MEDISEG](https://city.figshare.com/articles/dataset/MEDISEG/28574786), CC BY 4.0. The two example pictures are made from them.
