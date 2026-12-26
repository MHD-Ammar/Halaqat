/**
 * Mosque Requests Controller
 *
 * POST /mosque-requests is public (a mosque signs up); the rest is for the
 * platform owner, who approves or rejects each request.
 */

import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ThrottlerGuard } from "@nestjs/throttler";

import { CreateMosqueRequestDto } from "./dto/create-mosque-request.dto";
import { MosqueRequestsService } from "./mosque-requests.service";
import { PlatformOwnerGuard } from "./platform-owner.guard";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";

@ApiTags("Mosque requests")
@Controller("mosque-requests")
export class MosqueRequestsController {
  constructor(private readonly service: MosqueRequestsService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @ApiOperation({ summary: "Ask to add a mosque and its first admin (public)" })
  create(@Body() dto: CreateMosqueRequestDto) {
    return this.service.create(dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, PlatformOwnerGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({ summary: "List mosque requests (platform owner)" })
  findAll() {
    return this.service.findAll();
  }

  @Post(":id/approve")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, PlatformOwnerGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({ summary: "Approve a request: makes the mosque and its admin (platform owner)" })
  approve(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.approve(id);
  }

  @Post(":id/reject")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, PlatformOwnerGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({ summary: "Reject a request (platform owner)" })
  reject(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.reject(id);
  }
}
