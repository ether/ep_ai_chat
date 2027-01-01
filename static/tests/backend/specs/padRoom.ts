'use strict';

import {strict as assert} from 'assert';

const common = require('ep_etherpad-lite/tests/backend/common');
const {generateJWTToken} = common;
const randomString = require('ep_etherpad-lite/static/js/pad_utils').randomString;
const padManager = require('ep_etherpad-lite/node/db/PadManager');
const authorManager = require('ep_etherpad-lite/node/db/AuthorManager');
const padMessageHandler = require('ep_etherpad-lite/node/handler/PadMessageHandler');

const commentManager = require('ep_comments_page/commentManager');
const shared = require('ep_comments_page/static/js/shared');

const {announceAiAuthor, padRoom} = require('../../../../padEditor');
const {suggestEdit} = require('../../../../suggestEdit');

// The room core puts a pad's sockets in: prefixed on newer cores, the bare pad id on older ones.
const expectedRoom = (padId: string) => (typeof padMessageHandler.padRoom === 'function'
  ? padMessageHandler.padRoom(padId) : padId);

describe('ep_ai_chat - pad room naming', function () {
  let agent: any;

  before(async function () {
    agent = await common.init();
  });

  it('padRoom() matches the room core uses for a pad', function () {
    const padId = `test-room-${randomString(10)}`;
    assert.equal(padRoom(padId), expectedRoom(padId));
  });

  it('announceAiAuthor broadcasts to the pad room', async function () {
    const padId = `test-room-${randomString(10)}`;
    const {authorID} = await authorManager.createAuthor('AI Assistant');
    const rooms: string[] = [];
    const io = {
      sockets: {
        in: (room: string) => {
          rooms.push(room);
          return {emit: () => {}};
        },
      },
    };
    await announceAiAuthor(padId, authorID, io);
    assert.deepEqual(rooms, [expectedRoom(padId)]);
  });

  it('suggestEdit broadcasts the new comment to the pad room', async function () {
    const padId = `test-room-${randomString(10)}`;
    await agent.get(`/api/1/createPad?padID=${padId}&text=Some original sentence here`)
        .set('Authorization', await generateJWTToken());
    const pad = await padManager.getPad(padId);
    const rooms: string[] = [];
    const io = {
      to: (room: string) => {
        rooms.push(room);
        return {emit: () => {}};
      },
    };
    const result = await suggestEdit(pad, {
      findText: 'original sentence',
      replaceText: 'rewritten sentence',
      explanation: 'Improved clarity.',
    }, {
      requesterAuthorId: 'a.alice_room',
      aiAuthorId: 'a.test_ai_room',
      aiAuthorName: 'AI Assistant',
      commentManager,
      shared,
      io,
    });
    assert.ok(result.success, JSON.stringify(result));
    assert.deepEqual(rooms, [expectedRoom(padId)]);
  });
});
