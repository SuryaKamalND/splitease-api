const groupService = require('../services/groupService');

// POST /api/groups -> 201
async function create(req, res) {
  const group = await groupService.createGroup(req.user.id, req.body.name);
  res.status(201).json(group);
}

// GET /api/groups -> 200
async function listMine(req, res) {
  res.status(200).json(await groupService.listMyGroups(req.user.id));
}

// GET /api/groups/:groupId -> 200 (requireMember already checked 404/403)
async function getOne(req, res) {
  res.status(200).json(await groupService.getGroupWithMembers(req.group.id));
}

// POST /api/groups/:groupId/members -> 201
async function addMember(req, res) {
  const group = await groupService.addMember(req.group, req.user.id, req.body.userId);
  res.status(201).json(group);
}

module.exports = { create, listMine, getOne, addMember };
