// AUTO-GENERATED. DO NOT EDIT BY HAND.
// Run `node scripts/gen-service-types.js` to update.

//@ts-nocheck
import * as databaseService from '../services/databaseService.js';
import * as encryptionService from '../services/encryptionService.js';
import * as errorService from '../services/errorService.js';
import * as odinService from '../services/odinService.js';
import * as responseService from '../services/responseService.js';
import * as s3Service from '../services/s3Service.js';
import * as templateService from '../services/templateService.js';
import * as userService from '../services/userService.js';

export interface Services {
  QueryBuilder: typeof databaseService.QueryBuilder;
  cloneSchemaFromTemplate: typeof databaseService.cloneSchemaFromTemplate;
  copySystemTablesToTenant: typeof databaseService.copySystemTablesToTenant;
  createDatabase: typeof databaseService.createDatabase;
  db: typeof databaseService.db;
  dbMaster: typeof databaseService.dbMaster;
  dbSearch: typeof databaseService.dbSearch;
  getConnection: typeof databaseService.getConnection;
  getTenantDb: typeof databaseService.getTenantDb;
  sanitizeIdentifier: typeof databaseService.sanitizeIdentifier;
  searchEngine: typeof databaseService.searchEngine;
  tenantCache: typeof databaseService.tenantCache;
  tenantExecutor: typeof databaseService.tenantExecutor;
  transaction: typeof databaseService.transaction;
  caesarCustom: typeof encryptionService.caesarCustom;
  decrypt: typeof encryptionService.decrypt;
  decryptToBuffer: typeof encryptionService.decryptToBuffer;
  encrypt: typeof encryptionService.encrypt;
  forwardCaesarDayShift: typeof encryptionService.forwardCaesarDayShift;
  generateEnterpriseKey: typeof encryptionService.generateEnterpriseKey;
  reverseCaesarDayShift: typeof encryptionService.reverseCaesarDayShift;
  logError: typeof errorService.logError;
  decodeOdin: typeof odinService.decodeOdin;
  generateOdin: typeof odinService.generateOdin;
  handleBadRequest: typeof responseService.handleBadRequest;
  handleCreated: typeof responseService.handleCreated;
  handleError: typeof responseService.handleError;
  handleNotFound: typeof responseService.handleNotFound;
  handleSuccess: typeof responseService.handleSuccess;
  handleUnauthorised: typeof responseService.handleUnauthorised;
  handleUnderConstruction: typeof responseService.handleUnderConstruction;
  BucketWrapper: typeof s3Service.BucketWrapper;
  createBucket: typeof s3Service.createBucket;
  deleteBucket: typeof s3Service.deleteBucket;
  getPrefixSize: typeof s3Service.getPrefixSize;
  s3: typeof s3Service.s3;
  userDir: typeof s3Service.userDir;
  service1: typeof templateService.service1;
  service2: typeof templateService.service2;
  addUser: typeof userService.addUser;
  authoriseUser: typeof userService.authoriseUser;
  banUser: typeof userService.banUser;
  compareFingerprint: typeof userService.compareFingerprint;
  deleteUser: typeof userService.deleteUser;
  fetchUser: typeof userService.fetchUser;
  identifyUser: typeof userService.identifyUser;
  loginUser: typeof userService.loginUser;
  logoutUser: typeof userService.logoutUser;
  normalizeUser: typeof userService.normalizeUser;
  resetPassword: typeof userService.resetPassword;
  searchUser: typeof userService.searchUser;
  unbanUser: typeof userService.unbanUser;
  updateUser: typeof userService.updateUser;
}
