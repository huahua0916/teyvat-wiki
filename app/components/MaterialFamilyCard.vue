<script setup lang="ts">
import type { ResourceEntry } from "~/types";
defineProps<{ entry: ResourceEntry }>();
</script>
<template>
  <article class="material-family-card">
    <NuxtLink
      :to="`/materials/${entry.id}`"
      class="material-family-mobile"
      :aria-label="`查看${entry.familyName || entry.name}`"
    >
      <div class="material-mobile-art">
        <ArchiveImage
          :src="entry.weeklyBoss?.image || entry.image"
          :alt="entry.familyName || entry.name"
        />
      </div>
      <h3>{{ entry.familyName || entry.name }}</h3>
      <small v-if="(entry.members?.length || 0) > 1"
        >{{ entry.members?.length }}
        {{ entry.grouping === "weekly-boss" ? "种掉落" : "个品阶" }}</small
      >
      <small v-else>{{ entry.subcategory }}</small>
    </NuxtLink>
    <NuxtLink :to="`/materials/${entry.id}`" class="material-family-heading"
      ><ArchiveImage
        v-if="entry.weeklyBoss"
        class="weekly-card-boss"
        :src="entry.weeklyBoss.image"
        :alt="entry.weeklyBoss.name"
      />
      <div>
        <small
          >{{ entry.subcategory
          }}<span v-if="(entry.members?.length || 0) > 1">
            · {{ entry.members?.length }}
            {{ entry.grouping === "weekly-boss" ? "种掉落" : "个品阶" }}</span
          ></small
        >
        <h3>{{ entry.familyName || entry.name }}</h3>
      </div>
      <span aria-hidden="true">↗</span></NuxtLink
    >
    <div
      class="material-family-members"
      :class="{ single: entry.members?.length === 1 }"
      :style="{ '--member-count': entry.members?.length || 1 }"
    >
      <NuxtLink
        v-for="member in entry.members"
        :key="member.id"
        :to="{ ...materialDetailRoute(member.id), hash: entry.grouping === 'weekly-boss' ? `#material-${member.id}` : undefined }"
        :aria-label="`查看${member.name}，${member.rarity ? `${member.rarity}星` : '素材'}`"
        :class="`member-rarity-${member.rarity}`"
        ><ArchiveImage :src="member.image" :alt="member.name" />
        <div>
          <small v-if="member.imageUnavailable">暂无原图</small
          ><small v-else-if="member.rarity" class="member-stars">{{
            "✦".repeat(member.rarity)
          }}</small
          ><span>{{ member.name }}</span>
        </div></NuxtLink
      >
    </div>
  </article>
</template>
