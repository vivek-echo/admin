-- MySQL dump 10.13  Distrib 8.0.46, for Win64 (x86_64)
--
-- Host: 127.0.0.1    Database: node
-- ------------------------------------------------------
-- Server version	8.4.10

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `menus`
--

DROP TABLE IF EXISTS `menus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `menus` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `menuType` int NOT NULL COMMENT '1: Main Menu, 2: Sub-Menu, 3: Tabs, 4: Take-Action',
  `parentId` bigint unsigned DEFAULT NULL,
  `menuName` varchar(150) NOT NULL,
  `menuRouting` varchar(255) DEFAULT NULL,
  `menuIcon` varchar(100) DEFAULT NULL,
  `menuOrder` int NOT NULL DEFAULT '0',
  `status` int NOT NULL DEFAULT '1',
  `deletedFlag` int NOT NULL DEFAULT '0',
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `menus`
--

LOCK TABLES `menus` WRITE;
/*!40000 ALTER TABLE `menus` DISABLE KEYS */;
INSERT INTO `menus` VALUES (1,1,NULL,'Welcome','/application/welcome','mdi mdi-hand-wave',1,1,1,'2026-12-03 17:20:23','2026-12-03 18:09:49'),(2,1,NULL,'Dashboard','/dashboard','mdi mdi-home',2,1,0,'2026-12-03 17:20:23','2026-12-03 17:20:23'),(3,1,NULL,'Menu Management','/application/menu','mdi mdi-menu',3,1,0,'2026-12-03 17:20:23','2026-12-03 17:20:23'),(4,3,3,'Add Menu','/application/menu/add','mdi mdi-plus-box-outline',1,1,0,'2026-12-03 17:20:23','2026-12-03 17:20:23'),(5,3,3,'View Menus','/application/menu/view','mdi mdi-view-list',2,1,0,'2026-12-03 17:20:23','2026-12-03 17:20:23'),(6,1,NULL,'Role Management','/application/role','mdi mdi-shield-account',4,1,0,'2026-12-03 17:31:42','2026-12-03 17:31:42'),(7,3,6,'Add Role','/application/role/add','mdi mdi-plus-box-outline',1,1,0,'2026-12-03 17:31:42','2026-12-03 17:31:42'),(8,3,6,'View Roles','/application/role/view','mdi mdi-view-list',2,1,0,'2026-12-03 17:31:42','2026-12-03 17:31:42'),(9,1,NULL,'Menu Permissions','/application/permission','mdi mdi-shield-key',5,1,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(10,3,9,'Assign Permission','/application/permission/assign','mdi mdi-account-key',1,1,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(11,3,9,'View Permissions','/application/permission/view','mdi mdi-table-eye',2,1,0,'2026-12-03 17:50:40','2026-12-03 17:50:40');
/*!40000 ALTER TABLE `menus` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `revoked_tokens`
--

DROP TABLE IF EXISTS `revoked_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `revoked_tokens` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tokenHash` varchar(64) NOT NULL,
  `userId` bigint unsigned DEFAULT NULL,
  `expiresAt` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tokenHash` (`tokenHash`),
  KEY `revoked_tokens_expires_at` (`expiresAt`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `revoked_tokens`
--

LOCK TABLES `revoked_tokens` WRITE;
/*!40000 ALTER TABLE `revoked_tokens` DISABLE KEYS */;
INSERT INTO `revoked_tokens` VALUES (1,'54894fefcb9bbbbf7ab7293d3acbbb065d48b39e7c6b023c20059f511e702039',1,'2026-12-03 19:10:50','2026-12-03 18:18:03','2026-12-03 18:18:03');
/*!40000 ALTER TABLE `revoked_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_menu_permissions`
--

DROP TABLE IF EXISTS `role_menu_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_menu_permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `roleId` bigint unsigned NOT NULL,
  `menuId` bigint unsigned NOT NULL,
  `deletedFlag` int NOT NULL DEFAULT '0',
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `role_menu_permissions_role_id_menu_id` (`roleId`,`menuId`),
  KEY `role_menu_permissions_role_id` (`roleId`),
  KEY `role_menu_permissions_menu_id` (`menuId`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_menu_permissions`
--

LOCK TABLES `role_menu_permissions` WRITE;
/*!40000 ALTER TABLE `role_menu_permissions` DISABLE KEYS */;
INSERT INTO `role_menu_permissions` VALUES (1,1,1,1,'2026-12-03 17:50:40','2026-12-03 18:09:49'),(2,1,2,0,'2026-12-03 17:50:40','2026-12-03 18:08:11'),(3,1,3,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(4,1,4,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(5,1,5,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(6,1,6,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(7,1,7,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(8,1,8,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(9,1,9,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(10,1,10,0,'2026-12-03 17:50:40','2026-12-03 17:50:40'),(11,1,11,0,'2026-12-03 17:50:40','2026-12-03 17:50:40');
/*!40000 ALTER TABLE `role_menu_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `roleName` varchar(150) NOT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `deletedFlag` int NOT NULL DEFAULT '0',
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'Admin',1,0,'2026-12-03 17:33:41','2026-12-03 17:35:24'),(2,'Seller',1,0,'2026-12-03 18:08:54','2026-12-03 18:08:54');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `userType` int DEFAULT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `phone` varchar(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `password` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `role` int DEFAULT NULL,
  `dob` date DEFAULT NULL,
  `gender` int DEFAULT NULL,
  `profileImg` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `thumbnailImg` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `coverImg` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL,
  `deletedFlag` int DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `email_UNIQUE` (`email`),
  UNIQUE KEY `phone_UNIQUE` (`phone`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'EMP-9876',1,'Arjun Sharma','arjun.sharma@example.com','9876543210','$2b$10$RPufDWCtPwOur7gqnIuCQOaLx34h8QhbFZ0zqt29g0VfrJXRRykbe','2026-10-29 19:23:27','2026-12-03 17:34:00',1,'1995-08-24',1,'https://example.com/uploads/arjun_profile.png','https://example.com/uploads/arjun_thumb.png','https://example.com/uploads/arjun_cover.png',0);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-03 23:58:25
