import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";

import { DailyChallengeService } from "./daily-challenge.service";
import { Campaign } from "./entities/campaign.entity";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Admin Campaigns")
@Controller("admin/campaigns")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class CampaignsController {
  constructor(private readonly challengeService: DailyChallengeService) {}

  @Post()
  @ApiOperation({ summary: "Create a campaign for the admin's mosque (Admin)" })
  async createCampaign(@Body() dto: Partial<Campaign>, @CurrentMosqueId() mosqueId: string) {
    return this.challengeService.createCampaign(dto, mosqueId);
  }

  @Get()
  @ApiOperation({ summary: "List the admin's mosque campaigns (Admin)" })
  async getCampaigns(@CurrentMosqueId() mosqueId: string) {
    return this.challengeService.getCampaigns(mosqueId);
  }

  @Put(":id")
  @ApiOperation({ summary: "Update a campaign (Admin)" })
  async updateCampaign(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: Partial<Campaign>,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.challengeService.updateCampaign(id, mosqueId, dto);
  }
}
